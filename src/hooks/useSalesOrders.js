import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

export function calcDiscount(items, discountType, discountValue) {
  const subtotal = items.reduce(
    (s, i) => s + (parseFloat(i.unit_price) || 0) * (parseInt(i.quantity) || 0), 0
  )
  let discountAmount = 0
  if (discountType === 'percent')
    discountAmount = Math.min(subtotal * (parseFloat(discountValue) || 0) / 100, subtotal)
  else if (discountType === 'fixed')
    discountAmount = Math.min(parseFloat(discountValue) || 0, subtotal)
  return {
    subtotal:       Math.round(subtotal * 100) / 100,
    discountAmount: Math.round(discountAmount * 100) / 100,
    grandTotal:     Math.round((subtotal - discountAmount) * 100) / 100,
  }
}

export function useSalesOrders() {
  const [orders,  setOrders]  = useState([])
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('sales_orders')
      .select(`
        *,
        customers(id, name, email, phone, address),
        sales_order_items(
          id, quantity, unit_price, cost_price,
          products(id, name_en, name_ar, sku, quantity)
        )
      `)
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setOrders(data || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchOrders() }, [fetchOrders])

  async function getNextSoNumber() {
    const { data } = await supabase.from('sales_orders')
      .select('so_number').order('created_at', { ascending: false }).limit(1)
    if (data?.length) {
      const last = parseInt(data[0].so_number.replace('SO-', '')) || 0
      return `SO-${String(last + 1).padStart(4, '0')}`
    }
    return 'SO-0001'
  }

  async function createOrder(order, items) {
    const so_number = await getNextSoNumber()
    const { discountAmount, subtotal, grandTotal } = calcDiscount(
      items, order.discount_type, order.discount_value
    )
    const { data: so, error: soErr } = await supabase
      .from('sales_orders')
      .insert([{ ...order, so_number, discount_amount: discountAmount, subtotal, grand_total: grandTotal }])
      .select().single()
    if (soErr) return { error: soErr }

    const { error: itemsErr } = await supabase.from('sales_order_items').insert(
      items.map(i => ({
        so_id: so.id,
        product_id: i.product_id,
        quantity:   parseInt(i.quantity),
        unit_price: parseFloat(i.unit_price),
        cost_price: parseFloat(i.cost_price || 0),
      }))
    )
    if (!itemsErr) fetchOrders()
    return { data: so, error: itemsErr }
  }

  async function updateOrder(id, updates, items) {
    const discountCalc = items ? calcDiscount(items, updates.discount_type, updates.discount_value) : {}
    const { error } = await supabase.from('sales_orders').update({
      ...updates,
      ...(items ? {
        discount_amount: discountCalc.discountAmount,
        subtotal:        discountCalc.subtotal,
        grand_total:     discountCalc.grandTotal,
      } : {}),
    }).eq('id', id)
    if (!error && items) {
      await supabase.from('sales_order_items').delete().eq('so_id', id)
      await supabase.from('sales_order_items').insert(
        items.map(i => ({
          so_id: id,
          product_id: i.product_id,
          quantity:   parseInt(i.quantity),
          unit_price: parseFloat(i.unit_price),
          cost_price: parseFloat(i.cost_price || 0),
        }))
      )
    }
    if (!error) fetchOrders()
    return { error }
  }

  // Confirm → check stock → deduct → mark confirmed
  async function confirmOrder(id) {
    // Check stock first
    const { data: items } = await supabase
      .from('sales_order_items')
      .select('quantity, products(name_en, quantity)')
      .eq('so_id', id)

    const warnings = (items || []).filter(i => (i.products?.quantity || 0) < i.quantity)
    if (warnings.length > 0) {
      return {
        error: null,
        stockWarnings: warnings.map(i => ({
          name:      i.products?.name_en,
          required:  i.quantity,
          available: i.products?.quantity || 0,
        })),
      }
    }

    // Deduct stock
    try {
      await supabase.rpc('execute_stock_deduction', { p_so_id: id })
    } catch (_) {
      // Fallback manual deduction
      for (const item of (items || [])) {
        await supabase.from('products')
          .update({ quantity: supabase.raw(`quantity - ${item.quantity}`) })
          .eq('id', item.product_id)
      }
    }

    // Mark confirmed
    const { error } = await supabase.from('sales_orders')
      .update({ status: 'confirmed' }).eq('id', id)
    if (!error) fetchOrders()
    return { error, stockWarnings: [] }
  }

  async function updateStatus(id, status) {
    const { error } = await supabase.from('sales_orders').update({ status }).eq('id', id)
    if (!error) fetchOrders()
    return { error }
  }

  async function updateDeliveryStatus(id, delivery_status) {
    const { error } = await supabase.from('sales_orders').update({ delivery_status }).eq('id', id)
    if (!error) fetchOrders()
    return { error }
  }

  async function updatePaymentStatus(id, payment_status) {
    const { error } = await supabase.from('sales_orders').update({ payment_status }).eq('id', id)
    if (!error) fetchOrders()
    return { error }
  }

  const counts = {
    all:       orders.length,
    draft:     orders.filter(o => o.status === 'draft').length,
    confirmed: orders.filter(o => o.status === 'confirmed').length,
    cancelled: orders.filter(o => o.status === 'cancelled').length,
  }

  return {
    orders, loading, error, counts,
    createOrder, updateOrder, confirmOrder,
    updateStatus, updateDeliveryStatus, updatePaymentStatus,
    getNextSoNumber, refetch: fetchOrders,
  }
}
