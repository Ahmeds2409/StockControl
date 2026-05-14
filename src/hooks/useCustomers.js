import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

export function useCustomers() {
  const [customers, setCustomers] = useState([])
  const [loading,   setLoading]   = useState(true)
  const [error,     setError]     = useState(null)

  const fetchCustomers = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('name')
    if (error) setError(error.message)
    else setCustomers(data || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchCustomers() }, [fetchCustomers])

  async function addCustomer(customer) {
    const { error } = await supabase.from('customers').insert([customer])
    if (!error) fetchCustomers()
    return { error }
  }

  async function updateCustomer(id, updates) {
    const { error } = await supabase
      .from('customers').update(updates).eq('id', id)
    if (!error) fetchCustomers()
    return { error }
  }

  async function deleteCustomer(id) {
    const { error } = await supabase
      .from('customers').delete().eq('id', id)
    if (!error) fetchCustomers()
    return { error }
  }

  async function toggleActive(id, currentState) {
    const { error } = await supabase
      .from('customers')
      .update({ is_active: !currentState })
      .eq('id', id)
    if (!error) fetchCustomers()
    return { error }
  }

  async function fetchLedger(customerId) {
    const { data, error } = await supabase
      .from('invoices')
      .select('id, invoice_number, created_at, total, status, due_date')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: true })
    return { data: data || [], error }
  }

  return {
    customers, loading, error,
    addCustomer, updateCustomer, deleteCustomer, toggleActive,
    fetchLedger, refetch: fetchCustomers,
  }
}
