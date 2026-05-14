import { useState, useEffect } from 'react'
import { Plus, CreditCard, X, RefreshCw } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import Button from './Button'

const METHODS = [
  { value:'cash',     label:'Cash'          },
  { value:'transfer', label:'Bank transfer' },
  { value:'check',    label:'Check'         },
  { value:'other',    label:'Other'         },
]

/**
 * TYPE_CONFIG — one row per document type.
 *
 * sales_order:      money IN  (customer pays us for invoice)
 * purchase_order:   money OUT (we pay supplier)
 * sales_return:     money OUT (we refund customer) — cash leaves us
 * purchase_return:  money IN  (supplier refunds us) — cash comes in
 */
const TYPE_CONFIG = {
  sales_order: {
    direction:     'in',
    cashType:      'customer_payment',
    partyField:    'customer_name',
    descPrefix:    'Customer payment',
    amountLabel:   'Amount received (EGP)',
    actionLabel:   'Add payment',
    saveLabel:     'Save payment',
    historyLabel:  'Payment',
    historyBadge:  'bg-green-50 text-green-700',
    amountColor:   'text-green-600',
    progressColor: 'bg-primary',
    sign:          '+',
    paidWord:      'Received',
  },
  purchase_order: {
    direction:     'out',
    cashType:      'supplier_payment',
    partyField:    'supplier_name',
    descPrefix:    'Supplier payment',
    amountLabel:   'Amount paid (EGP)',
    actionLabel:   'Add payment',
    saveLabel:     'Save payment',
    historyLabel:  'Payment',
    historyBadge:  'bg-red-50 text-red-700',
    amountColor:   'text-red-600',
    progressColor: 'bg-red-400',
    sign:          '−',
    paidWord:      'Paid',
  },
  sales_return: {
    direction:     'out',            // cash OUT — refund going TO customer
    cashType:      'customer_payment',
    partyField:    'customer_name',
    descPrefix:    'Customer refund',
    amountLabel:   'Refund amount (EGP)',
    actionLabel:   'Record refund',
    saveLabel:     'Save refund',
    historyLabel:  'Refund OUT',
    historyBadge:  'bg-amber-50 text-amber-700',
    amountColor:   'text-amber-600',
    progressColor: 'bg-amber-400',
    sign:          '−',
    paidWord:      'Refunded',
  },
  purchase_return: {
    direction:     'in',             // cash IN — supplier refunds us
    cashType:      'supplier_payment',
    partyField:    'supplier_name',
    descPrefix:    'Supplier refund received',
    amountLabel:   'Refund received (EGP)',
    actionLabel:   'Record refund',
    saveLabel:     'Save refund',
    historyLabel:  'Refund IN',
    historyBadge:  'bg-blue-50 text-blue-700',
    amountColor:   'text-blue-600',
    progressColor: 'bg-blue-400',
    sign:          '+',
    paidWord:      'Received back',
  },
}

export default function PaymentPanel({
  referenceType,   // 'sales_order' | 'purchase_order' | 'sales_return' | 'purchase_return'
  referenceId,
  referenceLabel,
  partyName,
  totalAmount,
  onPaymentSaved,
}) {
  const cfg = TYPE_CONFIG[referenceType] || TYPE_CONFIG.sales_order

  const [payments,  setPayments]  = useState([])
  const [loading,   setLoading]   = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [showForm,  setShowForm]  = useState(false)
  const [saving,    setSaving]    = useState(false)
  const [saveError, setSaveError] = useState('')
  const [form, setForm] = useState({
    amount:         '',
    payment_date:   new Date().toISOString().slice(0, 10),
    payment_method: 'cash',
    notes:          '',
  })

  useEffect(() => { if (referenceId) load() }, [referenceId])

  async function load() {
    setLoading(true); setLoadError(null)
    const { data, error } = await supabase
      .from('cash_transactions').select('*')
      .eq('reference_type', referenceType)
      .eq('reference_id',   referenceId)
      .order('transaction_date', { ascending: false })
    if (error) setLoadError(error.message)
    else setPayments(data || [])
    setLoading(false)
  }

  const totalPaid   = payments.reduce((s, p) => s + parseFloat(p.amount || 0), 0)
  const remaining   = Math.max((totalAmount || 0) - totalPaid, 0)
  const paidPct     = totalAmount > 0 ? Math.min((totalPaid / totalAmount) * 100, 100) : 0
  const isSettled   = remaining <= 0.01

  async function handleSave(e) {
    e.preventDefault(); setSaveError('')
    const amt = parseFloat(form.amount)
    if (!amt || amt <= 0) { setSaveError('Amount must be greater than 0.'); return }
    setSaving(true)

    const description = form.notes
      ? `${cfg.descPrefix} — ${partyName} (${referenceLabel}) — ${form.notes}`
      : `${cfg.descPrefix} — ${partyName} (${referenceLabel})`

    const { error } = await supabase.from('cash_transactions').insert([{
      transaction_date: form.payment_date,
      type:             cfg.cashType,
      direction:        cfg.direction,
      amount:           amt,
      description,
      reference_type:   referenceType,
      reference_id:     referenceId,
      reference_label:  referenceLabel,
      [cfg.partyField]: partyName || null,
    }])

    if (error) { setSaveError(error.message); setSaving(false); return }

    // Sync payment_status on SO/PO (returns don't carry payment_status)
    if (referenceType === 'sales_order') {
      try { await supabase.rpc('sync_so_payment_status', { p_so_id: referenceId }) }
      catch (_) {
        const s = (totalPaid+amt) >= totalAmount ? 'paid' : 'partial'
        await supabase.from('sales_orders').update({ payment_status: s }).eq('id', referenceId)
      }
    } else if (referenceType === 'purchase_order') {
      try { await supabase.rpc('sync_po_payment_status', { p_po_id: referenceId }) }
      catch (_) {
        const s = (totalPaid+amt) >= totalAmount ? 'paid' : 'partial'
        await supabase.from('purchase_orders').update({ payment_status: s }).eq('id', referenceId)
      }
    }

    setSaving(false)
    setShowForm(false)
    setForm({ amount:'', payment_date: new Date().toISOString().slice(0,10), payment_method:'cash', notes:'' })
    await load()
    if (onPaymentSaved) onPaymentSaved()
  }

  return (
    <div className="bg-gray-50 rounded-xl border border-gray-200 p-3 space-y-3">

      {/* Summary */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 text-xs flex-wrap">
          <span className="text-gray-500">
            Total: <span className="font-medium text-gray-900">EGP {(totalAmount||0).toLocaleString()}</span>
          </span>
          <span className="text-gray-500">
            {cfg.paidWord}: <span className={`font-medium ml-0.5 ${cfg.amountColor}`}>
              EGP {totalPaid.toLocaleString()}
            </span>
          </span>
          {!isSettled && (
            <span className="text-gray-500">
              Remaining: <span className="font-medium text-gray-700">EGP {remaining.toLocaleString()}</span>
            </span>
          )}
          {isSettled && (
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-green-50 text-green-700">
              ✓ Settled
            </span>
          )}
        </div>
        <div className="flex gap-1">
          <button onClick={load} className="text-gray-400 hover:text-gray-600 p-1" title="Refresh">
            <RefreshCw size={11}/>
          </button>
          {!isSettled && !showForm && (
            <Button variant="default" size="sm"
              onClick={() => { setShowForm(true); setForm(f=>({...f, amount: remaining.toFixed(2)})) }}>
              <Plus size={10}/> {cfg.actionLabel}
            </Button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${isSettled ? 'bg-green-500' : cfg.progressColor}`}
          style={{ width:`${paidPct}%` }}/>
      </div>

      {/* Form */}
      {showForm && (
        <form onSubmit={handleSave} className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
          <div className="flex items-center justify-between mb-1">
            <p className="text-[11px] font-medium text-gray-700 flex items-center gap-1">
              <CreditCard size={11}/> {cfg.descPrefix}
            </p>
            <button type="button" onClick={() => { setShowForm(false); setSaveError('') }}
              className="text-gray-400 hover:text-gray-600"><X size={12}/></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-gray-500 mb-0.5">{cfg.amountLabel} *</label>
              <input type="number" min="0.01" step="0.01" required
                value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))}
                className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs focus:outline-none focus:border-primary"/>
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 mb-0.5">Date</label>
              <input type="date" value={form.payment_date}
                onChange={e=>setForm(f=>({...f,payment_date:e.target.value}))}
                className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs focus:outline-none focus:border-primary"/>
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 mb-0.5">Method</label>
              <select value={form.payment_method}
                onChange={e=>setForm(f=>({...f,payment_method:e.target.value}))}
                className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs bg-white focus:outline-none">
                {METHODS.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 mb-0.5">Notes</label>
              <input value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))}
                placeholder="optional"
                className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs focus:outline-none focus:border-primary"/>
            </div>
          </div>
          {saveError && <p className="text-[10px] text-red-500">{saveError}</p>}
          <Button type="submit" variant="primary" size="sm" disabled={saving} className="w-full">
            {saving ? 'Saving…' : cfg.saveLabel}
          </Button>
        </form>
      )}

      {/* History */}
      {loading ? (
        <p className="text-[10px] text-gray-400">Loading…</p>
      ) : loadError ? (
        <p className="text-[10px] text-red-500">{loadError}</p>
      ) : payments.length === 0 ? (
        <p className="text-[10px] text-gray-400">No {referenceType.includes('return') ? 'refunds' : 'payments'} recorded yet</p>
      ) : (
        <div className="space-y-1">
          {payments.map(p => (
            <div key={p.id}
              className="flex items-center justify-between text-[10px] text-gray-600
                         bg-white rounded border border-gray-100 px-2 py-1.5">
              <div className="flex items-center gap-2">
                <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded-full ${cfg.historyBadge}`}>
                  {cfg.historyLabel}
                </span>
                <span className="text-gray-400">
                  {new Date(p.transaction_date).toLocaleDateString('en-GB')}
                </span>
                {p.notes && (
                  <span className="text-gray-400 truncate max-w-[120px]">{p.notes}</span>
                )}
              </div>
              <span className={`font-medium ${cfg.amountColor}`}>
                {cfg.sign} EGP {parseFloat(p.amount).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
