import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'

export function useCash() {
  const [transactions, setTransactions] = useState([])
  const [settings,     setSettings]     = useState({ id: null, opening_balance: 0, opening_date: '' })
  const [loading,      setLoading]      = useState(true)
  const [error,        setError]        = useState(null)

  const fetchSettings = useCallback(async () => {
    const { data } = await supabase
      .from('cash_settings').select('*')
      .order('updated_at', { ascending: false }).limit(1)
    if (data?.length) setSettings(data[0])
  }, [])

  const fetchTransactions = useCallback(async () => {
    setLoading(true); setError(null)
    const { data, error: err } = await supabase
      .from('cash_transactions').select('*')
      .order('transaction_date', { ascending: true })
      .order('created_at',       { ascending: true })
    if (err) { setError(err.message); setTransactions([]) }
    else setTransactions(data || [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchSettings(); fetchTransactions() }, [])

  // ── Running balance ───────────────────────────────────────
  function computeLedger(txList, openingBalance) {
    let bal = parseFloat(openingBalance) || 0
    return txList.map(tx => {
      if (tx.type === 'opening') bal = parseFloat(tx.amount) || 0
      else bal += tx.direction === 'in' ? parseFloat(tx.amount) : -parseFloat(tx.amount)
      return { ...tx, running_balance: Math.round(bal * 100) / 100 }
    })
  }

  const ledger         = computeLedger(transactions, settings.opening_balance)
  const currentBalance = ledger.length > 0 ? ledger[ledger.length - 1].running_balance : (settings.opening_balance || 0)
  const totalIn        = transactions.filter(t => t.direction === 'in'  && t.type !== 'opening').reduce((s, t) => s + parseFloat(t.amount), 0)
  const totalOut       = transactions.filter(t => t.direction === 'out').reduce((s, t) => s + parseFloat(t.amount), 0)

  // ── Save opening balance ──────────────────────────────────
  async function saveSettings(openingBalance, openingDate) {
    const val = parseFloat(openingBalance) || 0
    if (settings.id) {
      await supabase.from('cash_settings')
        .update({ opening_balance: val, opening_date: openingDate, updated_at: new Date().toISOString() })
        .eq('id', settings.id)
    } else {
      await supabase.from('cash_settings').insert([{ opening_balance: val, opening_date: openingDate }])
    }
    await supabase.from('cash_transactions').delete().eq('type', 'opening')
    if (val !== 0) {
      await supabase.from('cash_transactions').insert([{
        transaction_date: openingDate || new Date().toISOString().slice(0, 10),
        type: 'opening', direction: val >= 0 ? 'in' : 'out',
        amount: Math.abs(val), description: 'Opening Balance',
      }])
    }
    await fetchSettings(); await fetchTransactions()
    return { error: null }
  }

  // ── Sync payment_status on SO/PO ─────────────────────────
  async function syncPaymentStatus(referenceType, referenceId) {
    if (!referenceId) return
    try {
      if (referenceType === 'sales_order') {
        await supabase.rpc('sync_so_payment_status', { p_so_id: referenceId })
      } else if (referenceType === 'purchase_order') {
        await supabase.rpc('sync_po_payment_status', { p_po_id: referenceId })
      }
    } catch (_) {
      // Manual fallback
      const dir = referenceType === 'sales_order' ? 'in' : 'out'
      const { data: txs } = await supabase.from('cash_transactions').select('amount')
        .eq('reference_type', referenceType).eq('reference_id', referenceId).eq('direction', dir)
      const paid = (txs || []).reduce((s, t) => s + parseFloat(t.amount), 0)

      let total = 0
      if (referenceType === 'sales_order') {
        const { data: so } = await supabase.from('sales_orders')
          .select('grand_total,subtotal').eq('id', referenceId).single()
        total = so?.grand_total || so?.subtotal || 0
        const status = paid <= 0 ? 'unpaid' : total > 0 && paid >= total ? 'paid' : 'partial'
        await supabase.from('sales_orders').update({ payment_status: status }).eq('id', referenceId)
      } else {
        const { data: items } = await supabase.from('purchase_order_items')
          .select('quantity,unit_cost').eq('po_id', referenceId)
        total = (items || []).reduce((s, i) => s + i.quantity * i.unit_cost, 0)
        const status = paid <= 0 ? 'unpaid' : total > 0 && paid >= total ? 'paid' : 'partial'
        await supabase.from('purchase_orders').update({ payment_status: status }).eq('id', referenceId)
      }
    }
  }

  // ── Add transaction — writes to cash_transactions ─────────
  async function addTransaction(tx) {
    const row = {
      transaction_date: tx.date || new Date().toISOString().slice(0, 10),
      type:             tx.type             || 'general',
      direction:        tx.direction,
      amount:           parseFloat(tx.amount),
      description:      tx.description      || null,
      reference_type:   tx.reference_type   || null,
      reference_id:     tx.reference_id     || null,
      reference_label:  tx.reference_label  || null,
      customer_name:    tx.customer_name    || null,
      supplier_name:    tx.supplier_name    || null,
    }

    const { error } = await supabase.from('cash_transactions').insert([row])

    if (!error) {
      // Sync payment status on linked document
      if (tx.reference_id && tx.reference_type) {
        await syncPaymentStatus(tx.reference_type, tx.reference_id)
      }
      await fetchTransactions()
    }
    return { error }
  }

  // ── Edit ──────────────────────────────────────────────────
  async function editTransaction(id, updates) {
    const old = transactions.find(t => t.id === id)
    const { error } = await supabase.from('cash_transactions').update({
      transaction_date: updates.date,
      amount:           parseFloat(updates.amount),
      description:      updates.description,
      direction:        updates.direction,
      customer_name:    updates.party_name || null,
    }).eq('id', id)
    if (!error) {
      if (old?.reference_id) await syncPaymentStatus(old.reference_type, old.reference_id)
      await fetchTransactions()
    }
    return { error }
  }

  // ── Delete ────────────────────────────────────────────────
  async function deleteTransaction(id) {
    const old = transactions.find(t => t.id === id)
    const { error } = await supabase.from('cash_transactions').delete().eq('id', id)
    if (!error) {
      if (old?.reference_id) await syncPaymentStatus(old.reference_type, old.reference_id)
      await fetchTransactions()
    }
    return { error }
  }

  // ── Fetch payments for a reference (SO or PO) ────────────
  async function fetchPaymentsForRef(referenceType, referenceId) {
    const { data, error } = await supabase
      .from('cash_transactions').select('*')
      .eq('reference_type', referenceType)
      .eq('reference_id', referenceId)
      .order('transaction_date', { ascending: false })
    return { data: data || [], error }
  }

  return {
    transactions, ledger, settings, loading, error,
    currentBalance, totalIn, totalOut,
    saveSettings,
    addTransaction, editTransaction, deleteTransaction,
    fetchPaymentsForRef,
    refetch: fetchTransactions,
  }
}
