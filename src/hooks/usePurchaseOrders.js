import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

export function usePurchaseOrders() {
  const [orders,  setOrders]  = useState([])
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error: fetchErr } = await supabase
      .from('purchase_orders')
      .select(`
        *,
        suppliers(id, name, contact_person, email, phone),
        purchase_order_items(
          id, quantity, unit_cost,
          products(id, name_en, name_ar, sku, quantity, cost_price)
        )
      `)
      .order('created_at', { ascending: false })
    if (fetchErr) { setError(fetchErr.message); setOrders([]) }
    else setOrders(data || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchOrders() }, [fetchOrders])

  async function getNextPoNumber() {
    const { data } = await supabase.from('purchase_orders')
      .select('po_number').order('created_at', { ascending: false }).limit(1)
    if (data?.length) {
      const match = data[0].po_number?.match(/^PO-(\d+)$/)
      return `PO-${String((match ? parseInt(match[1]) : 0) + 1).padStart(4, '0')}`
    }
    return 'PO-0001'
  }

  async function createOrder(orderData, items) {
    const po_number = await getNextPoNumber()
    const { data: po, error: poErr } = await supabase
      .from('purchase_orders')
      .insert([{
        po_number,
        supplier_id:       orderData.supplier_id       || null,
        invoice_ref:       orderData.invoice_ref       || null,
        expected_delivery: orderData.expected_delivery || null,
        notes:             orderData.notes             || null,
        status:            orderData.status            || 'draft',
      }])
      .select().single()
    if (poErr) return { error: poErr, data: null }

    const valid = (items || []).filter(i => i.product_id && i.quantity && i.unit_cost)
    if (valid.length) {
      await supabase.from('purchase_order_items').insert(
        valid.map(i => ({
          po_id:      po.id,
          product_id: i.product_id,
          quantity:   parseInt(i.quantity),
          unit_cost:  parseFloat(i.unit_cost),
        }))
      )
    }
    await fetchOrders()
    return { error: null, data: po }
  }

  async function updateOrder(id, orderData, items) {
    const { error: updateErr } = await supabase.from('purchase_orders').update({
      supplier_id:       orderData.supplier_id       || null,
      invoice_ref:       orderData.invoice_ref       || null,
      expected_delivery: orderData.expected_delivery || null,
      notes:             orderData.notes             || null,
      status:            orderData.status            || 'draft',
    }).eq('id', id)
    if (updateErr) return { error: updateErr }

    await supabase.from('purchase_order_items').delete().eq('po_id', id)
    const valid = (items || []).filter(i => i.product_id && i.quantity && i.unit_cost)
    if (valid.length) {
      await supabase.from('purchase_order_items').insert(
        valid.map(i => ({
          po_id: id,
          product_id: i.product_id,
          quantity:   parseInt(i.quantity),
          unit_cost:  parseFloat(i.unit_cost),
        }))
      )
    }
    await fetchOrders()
    return { error: null }
  }

  // Mark delivered → increase inventory stock
  async function markDelivered(id) {
    const { error } = await supabase.from('purchase_orders')
      .update({ status: 'delivered' }).eq('id', id)

    if (!error) {
      // Increase stock with weighted avg cost
      try {
        await supabase.rpc('update_stock_on_po_delivery', { p_po_id: id })
      } catch (_) {
        // Fallback: manual update
        const { data: items } = await supabase.from('purchase_order_items')
          .select('product_id, quantity, unit_cost').eq('po_id', id)
        for (const item of (items || [])) {
          const { data: prod } = await supabase.from('products')
            .select('quantity, cost_price').eq('id', item.product_id).single()
          if (prod) {
            const newQty  = prod.quantity + item.quantity
            const newCost = newQty > 0
              ? ((prod.quantity * prod.cost_price) + (item.quantity * item.unit_cost)) / newQty
              : item.unit_cost
            await supabase.from('products').update({
              quantity:   newQty,
              cost_price: Math.round(newCost * 100) / 100,
            }).eq('id', item.product_id)
          }
        }
      }
      await fetchOrders()
    }
    return { error }
  }

  async function updateStatus(id, status) {
    const { error } = await supabase.from('purchase_orders').update({ status }).eq('id', id)
    if (!error) await fetchOrders()
    return { error }
  }

  const counts = {
    all:       orders.length,
    draft:     orders.filter(o => o.status === 'draft').length,
    submitted: orders.filter(o => o.status === 'submitted').length,
    delivered: orders.filter(o => o.status === 'delivered').length,
    cancelled: orders.filter(o => o.status === 'cancelled').length,
  }

  return {
    orders, loading, error, counts,
    createOrder, updateOrder, markDelivered, updateStatus,
    getNextPoNumber, refetch: fetchOrders,
  }
}
