import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

export function useSuppliers() {
  const [suppliers, setSuppliers] = useState([])
  const [loading,   setLoading]   = useState(true)
  const [error,     setError]     = useState(null)

  const fetchSuppliers = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('suppliers')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setSuppliers(data || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchSuppliers() }, [fetchSuppliers])

  async function addSupplier(supplier) {
    const { error } = await supabase.from('suppliers').insert([supplier])
    if (!error) fetchSuppliers()
    return { error }
  }

  async function updateSupplier(id, updates) {
    const { error } = await supabase
      .from('suppliers').update(updates).eq('id', id)
    if (!error) fetchSuppliers()
    return { error }
  }

  async function deleteSupplier(id) {
    const { error } = await supabase
      .from('suppliers').delete().eq('id', id)
    if (!error) fetchSuppliers()
    return { error }
  }

  async function toggleActive(id, currentState) {
    const { error } = await supabase
      .from('suppliers')
      .update({ is_active: !currentState })
      .eq('id', id)
    if (!error) fetchSuppliers()
    return { error }
  }

  async function fetchLogs(supplierId) {
    const { data, error } = await supabase
      .from('supplier_logs')
      .select('*, profiles(full_name)')
      .eq('supplier_id', supplierId)
      .order('created_at', { ascending: false })
    return { data: data || [], error }
  }

  async function addLog(log) {
    const { error } = await supabase.from('supplier_logs').insert([log])
    return { error }
  }

  async function fetchLedger(supplierId) {
    const { data, error } = await supabase
      .from('purchase_orders')
      .select('id, po_number, invoice_ref, created_at, status, expected_delivery')
      .eq('supplier_id', supplierId)
      .order('created_at', { ascending: true })
    return { data: data || [], error }
  }

  return {
    suppliers, loading, error,
    addSupplier, updateSupplier, deleteSupplier, toggleActive,
    fetchLogs, addLog, fetchLedger,
    refetch: fetchSuppliers,
  }
}
