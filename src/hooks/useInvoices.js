import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

export function useInvoices() {
  const [invoices, setInvoices] = useState([])
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState(null)

  const fetchInvoices = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('invoices')
      .select(`
        *,
        customers(id, name, email, phone, address),
        profiles(full_name),
        invoice_items(
          id, quantity, unit_price, cost_price,
          products(id, name_en, name_ar, sku)
        )
      `)
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setInvoices(data || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchInvoices() }, [fetchInvoices])

  async function getNextInvoiceNumber() {
    const { data } = await supabase
      .from('invoices')
      .select('invoice_number')
      .order('created_at', { ascending: false })
      .limit(1)
    if (data && data.length > 0) {
      const match = data[0].invoice_number?.match(/^INV-(\d+)$/)
      const last  = match ? parseInt(match[1]) : 0
      return `INV-${String(last + 1).padStart(4, '0')}`
    }
    return 'INV-0001'
  }

  async function createInvoice(invoice, items) {
    const invoice_number = await getNextInvoiceNumber()
    const subtotal = items.reduce((s, i) => s + i.quantity * i.unit_price, 0)
    const { data, error } = await supabase
      .from('invoices')
      .insert([{
        ...invoice,
        invoice_number,
        total:           subtotal,
        status:          'unpaid',
        delivery_status: 'pending',
      }])
      .select()
      .single()
    if (error) return { error }
    const itemsWithId = items.map(i => ({ ...i, invoice_id: data.id }))
    const { error: itemsError } = await supabase
      .from('invoice_items').insert(itemsWithId)
    if (!itemsError) fetchInvoices()
    return { data, error: itemsError }
  }

  async function updatePaymentStatus(id, status) {
    const { error } = await supabase
      .from('invoices').update({ status }).eq('id', id)
    if (!error) fetchInvoices()
    return { error }
  }

  async function updateDeliveryStatus(id, delivery_status) {
    const { error } = await supabase
      .from('invoices').update({ delivery_status }).eq('id', id)
    if (!error) fetchInvoices()
    return { error }
  }

  const unpaidCount = invoices.filter(i => i.status === 'unpaid').length
  const totalUnpaid = invoices
    .filter(i => i.status === 'unpaid')
    .reduce((s, i) => s + (i.total || 0), 0)

  return {
    invoices, loading, error, unpaidCount, totalUnpaid,
    createInvoice,
    updatePaymentStatus,
    updateDeliveryStatus,
    // keep old name as alias so existing code doesn't break
    updateStatus: updatePaymentStatus,
    getNextInvoiceNumber,
    refetch: fetchInvoices,
  }
}
