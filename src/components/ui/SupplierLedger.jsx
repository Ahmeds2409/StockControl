import { useState, useEffect } from 'react'
import { Download } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import Card from './Card'

export default function SupplierLedger({ supplierId, supplierName }) {
  const [rows,    setRows]    = useState([])
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState({
    totalOrdered: 0, totalReturned: 0, totalPaid: 0, totalRefunded: 0, outstanding: 0,
  })

  useEffect(() => { if (supplierId) load() }, [supplierId])

  async function load() {
    setLoading(true)

    // 1. All purchase orders for this supplier
    const { data: pos } = await supabase
      .from('purchase_orders')
      .select('id, po_number, created_at, status, purchase_order_items(quantity, unit_cost)')
      .eq('supplier_id', supplierId)
      .order('created_at', { ascending: true })

    const poIds = (pos || []).map(p => p.id)

    // 2. Payments made to supplier (cash OUT)
    let payments = []
    if (poIds.length) {
      const { data: txs } = await supabase
        .from('cash_transactions').select('*')
        .eq('reference_type', 'purchase_order').in('reference_id', poIds)
        .order('transaction_date', { ascending: true })
      payments = txs || []
    }

    // 3. Purchase returns against those POs
    let returnList = []
    if (poIds.length) {
      const { data: rs } = await supabase
        .from('purchase_returns')
        .select(`
          id, return_number, created_at, status, po_id, reason,
          purchase_return_items(quantity, unit_cost)
        `)
        .in('po_id', poIds)
        .eq('status', 'confirmed')
        .order('created_at', { ascending: true })
      returnList = rs || []
    }

    // 4. Refund cash transactions (direction='in' = supplier refunded us)
    const returnIds = returnList.map(r => r.id)
    let refundTxList = []
    if (returnIds.length) {
      const { data: rt } = await supabase
        .from('cash_transactions').select('*')
        .eq('reference_type', 'purchase_return').in('reference_id', returnIds)
        .order('transaction_date', { ascending: true })
      refundTxList = rt || []
    }

    // Build events
    const events = []

    // GRNs — delivered POs (debit — we owe supplier)
    ;(pos || []).forEach(po => {
      if (po.status === 'delivered') {
        const total = (po.purchase_order_items || []).reduce((s, i) => s + (i.quantity || 0) * (i.unit_cost || 0), 0)
        events.push({
          date:   po.created_at,
          type:   'grn',
          ref:    po.po_number,
          desc:   `Goods received — ${po.po_number}`,
          debit:  total,
          credit: 0,
        })
      }
    })

    // Payments we made to supplier (credit — reduces what we owe)
    payments.forEach(p => {
      const po = (pos || []).find(po => po.id === p.reference_id)
      events.push({
        date:   p.transaction_date || p.created_at,
        type:   'payment',
        ref:    po?.po_number || p.reference_label || '',
        desc:   p.description || 'Payment to supplier',
        debit:  0,
        credit: parseFloat(p.amount || 0),
      })
    })

    // Purchase returns (credit — reduces what we owe; we sent goods back)
    returnList.forEach(ret => {
      const retTotal = (ret.purchase_return_items || [])
        .reduce((s, i) => s + (i.quantity || 0) * (i.unit_cost || 0), 0)
      const po = (pos || []).find(p => p.id === ret.po_id)
      events.push({
        date:   ret.created_at,
        type:   'return',
        ref:    ret.return_number,
        desc:   `Purchase return — ${po?.po_number || ''}`,
        debit:  0,         // reduces what we owe supplier
        credit: retTotal,  // credit on our side
      })
    })

    // Refunds from supplier (debit — supplier sent us money back)
    refundTxList.forEach(tx => {
      events.push({
        date:   tx.transaction_date || tx.created_at,
        type:   'refund',
        ref:    tx.reference_label || '',
        desc:   tx.description || 'Refund from supplier',
        debit:  parseFloat(tx.amount || 0),  // money IN from supplier (show as debit = reduces our balance)
        credit: 0,
      })
    })

    events.sort((a, b) => new Date(a.date) - new Date(b.date))

    // Running balance: positive = we owe supplier; negative = supplier owes us
    let balance = 0
    const withBal = events.map(ev => {
      balance += ev.debit - ev.credit
      return { ...ev, balance }
    })
    setRows(withBal)

    const totalOrdered  = (pos || []).filter(p => p.status === 'delivered')
      .reduce((s, po) => s + (po.purchase_order_items || []).reduce((ss, i) => ss + (i.quantity || 0) * (i.unit_cost || 0), 0), 0)
    const totalReturned = returnList.reduce((s, r) =>
      s + (r.purchase_return_items || []).reduce((ss, i) => ss + (i.quantity || 0) * (i.unit_cost || 0), 0), 0)
    const totalPaid     = payments.reduce((s, p) => s + parseFloat(p.amount || 0), 0)
    const totalRefunded = refundTxList.reduce((s, p) => s + parseFloat(p.amount || 0), 0)
    const outstanding   = totalOrdered - totalReturned - totalPaid + totalRefunded

    setSummary({ totalOrdered, totalReturned, totalPaid, totalRefunded, outstanding })
    setLoading(false)
  }

  function exportCSV() {
    const h = ['Date','Type','Reference','Description','Debit (EGP)','Credit (EGP)','Balance (EGP)'].join(',')
    const dataRows = rows.map(r => [
      new Date(r.date).toLocaleDateString('en-GB'),
      r.type,
      `"${r.ref || ''}"`,
      `"${r.desc || ''}"`,
      r.debit > 0 ? r.debit.toFixed(2) : '',
      r.credit > 0 ? r.credit.toFixed(2) : '',
      r.balance.toFixed(2),
    ].join(','))
    const blob = new Blob([[h, ...dataRows].join('\n')], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url
    a.download = `supplier_ledger_${(supplierName || supplierId || '').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`
    a.click(); URL.revokeObjectURL(url)
  }

  const BADGE_STYLES = {
    grn:     'bg-amber-50 text-amber-700',
    payment: 'bg-green-50 text-green-700',
    return:  'bg-blue-50 text-blue-700',
    refund:  'bg-purple-50 text-purple-700',
  }
  const BADGE_LABELS = {
    grn:'GRN', payment:'Payment', return:'Return', refund:'Refund from supplier',
  }

  if (loading) return <div className="text-xs text-gray-400 py-6 text-center">Loading ledger…</div>

  return (
    <div className="space-y-4">

      {/* KPI grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label:'Total ordered',  value:`EGP ${summary.totalOrdered.toLocaleString()}`,  cls:'' },
          { label:'Returned',       value:`EGP ${summary.totalReturned.toLocaleString()}`,  cls:summary.totalReturned>0?'text-blue-600':'' },
          { label:'Paid',           value:`EGP ${summary.totalPaid.toLocaleString()}`,      cls:'text-green-600' },
          { label:'Refunded',       value:`EGP ${summary.totalRefunded.toLocaleString()}`,  cls:summary.totalRefunded>0?'text-purple-600':'' },
          { label:'Outstanding',
            value:`EGP ${Math.abs(summary.outstanding).toLocaleString()}`,
            cls: summary.outstanding > 0 ? 'text-red-600' : summary.outstanding < 0 ? 'text-purple-600' : 'text-green-600',
            sub: summary.outstanding > 0 ? 'We owe supplier' : summary.outstanding < 0 ? 'Supplier owes us' : 'Settled' },
        ].map(({ label, value, cls, sub }) => (
          <div key={label} className="bg-gray-50 rounded-lg p-3">
            <p className="text-[10px] text-gray-500 mb-1">{label}</p>
            <p className={`text-sm font-medium ${cls || 'text-gray-900'}`}>{value}</p>
            {sub && <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>}
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-[10px] text-gray-500 flex-wrap">
        {['grn','payment','return','refund'].map(t=>(
          <span key={t} className="flex items-center gap-1.5">
            <span className={`px-1.5 py-0.5 rounded-full font-medium ${BADGE_STYLES[t]}`}>{BADGE_LABELS[t]}</span>
            {t==='grn'     && 'goods received (we owe supplier)'}
            {t==='payment' && 'we paid supplier'}
            {t==='return'  && 'goods sent back'}
            {t==='refund'  && 'supplier refunded us'}
          </span>
        ))}
      </div>

      <Card>
        <div className="p-3 border-b border-gray-100 flex items-center justify-between">
          <p className="text-xs font-medium text-gray-900">
            Transaction history{supplierName ? ` — ${supplierName}` : ''}
          </p>
          <button onClick={exportCSV}
            className="h-7 px-2.5 text-[10px] border border-gray-200 rounded-lg bg-white
                       text-gray-600 hover:bg-gray-50 flex items-center gap-1 transition-colors">
            <Download size={11}/> Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Date</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Type</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Reference</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Description</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Debit (EGP)</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Credit (EGP)</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <td className="px-3 py-2 text-gray-400 text-[10px] italic" colSpan={6}>Opening balance</td>
                <td className="px-3 py-2 text-right font-medium text-gray-700">0</td>
              </tr>
              {rows.length === 0 ? (
                <tr><td colSpan={7} className="px-3 py-6 text-center text-xs text-gray-400">No transactions yet</td></tr>
              ) : rows.map((row, i) => (
                <tr key={i} className={`border-b border-gray-100 hover:bg-gray-50
                  ${row.type==='payment'?'bg-green-50/20':row.type==='return'||row.type==='refund'?'bg-blue-50/10':'bg-amber-50/10'}`}>
                  <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{new Date(row.date).toLocaleDateString('en-GB')}</td>
                  <td className="px-3 py-2">
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${BADGE_STYLES[row.type]||'bg-gray-100 text-gray-600'}`}>
                      {BADGE_LABELS[row.type]||row.type}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium text-gray-900">{row.ref}</td>
                  <td className="px-3 py-2 hidden sm:table-cell text-gray-600">{row.desc}</td>
                  <td className={`px-3 py-2 text-right font-medium ${row.debit>0?'text-red-600':'text-gray-300'}`}>
                    {row.debit>0?row.debit.toLocaleString():'—'}
                  </td>
                  <td className={`px-3 py-2 text-right font-medium ${row.credit>0?'text-green-600':'text-gray-300'}`}>
                    {row.credit>0?row.credit.toLocaleString():'—'}
                  </td>
                  <td className={`px-3 py-2 text-right font-medium
                    ${row.balance>0?'text-red-600':row.balance<0?'text-purple-600':'text-green-600'}`}>
                    {row.balance.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">
          {rows.length} entries · Balance: <span className={`font-medium ${
            (rows[rows.length-1]?.balance||0)>0?'text-red-600':
            (rows[rows.length-1]?.balance||0)<0?'text-purple-600':'text-green-600'
          }`}>{rows.length?`EGP ${rows[rows.length-1].balance.toLocaleString()}`:'EGP 0'}</span>
        </div>
      </Card>
    </div>
  )
}
