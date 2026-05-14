import { useState, useEffect } from 'react'
import { Download } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import Card from './Card'

export default function CustomerLedger({ customerId, customerName }) {
  const [rows,    setRows]    = useState([])
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState({
    invoiced: 0, returned: 0, paid: 0, refunded: 0, outstanding: 0, count: 0,
  })

  useEffect(() => { if (customerId) load() }, [customerId])

  async function load() {
    setLoading(true)

    // 1. All sales orders for this customer
    const { data: soList } = await supabase
      .from('sales_orders')
      .select('id, so_number, created_at, status, grand_total, discount_amount, payment_status, subtotal')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: true })

    const soIds = (soList || []).map(s => s.id)

    // 2. Cash transactions linked to those SOs (payments IN)
    let payList = []
    if (soIds.length) {
      const { data: ps } = await supabase
        .from('cash_transactions').select('*')
        .eq('reference_type', 'sales_order').in('reference_id', soIds)
        .order('transaction_date', { ascending: true })
      payList = ps || []
    }

    // 3. Sales returns for those SOs (credits to customer)
    let returnList = []
    if (soIds.length) {
      const { data: rs } = await supabase
        .from('sales_returns')
        .select(`
          id, return_number, created_at, status, so_id, reason,
          sales_return_items(quantity, unit_price)
        `)
        .in('so_id', soIds)
        .eq('status', 'confirmed')
        .order('created_at', { ascending: true })
      returnList = rs || []
    }

    // 4. Refund cash transactions (direction='out' for customer returns)
    //    These are written by confirm_sales_return() with reference_type='sales_return'
    const returnIds = returnList.map(r => r.id)
    let refundTxList = []
    if (returnIds.length) {
      const { data: rt } = await supabase
        .from('cash_transactions').select('*')
        .eq('reference_type', 'sales_return').in('reference_id', returnIds)
        .order('transaction_date', { ascending: true })
      refundTxList = rt || []
    }

    // Build events
    const events = []

    // Invoices (debit — customer owes us)
    ;(soList || []).forEach(so => {
      if (so.status === 'confirmed' || so.status === 'cancelled') {
        events.push({
          date:        so.created_at,
          type:        'invoice',
          ref:         so.so_number,
          description: 'Sales invoice',
          debit:       so.grand_total || so.subtotal || 0,
          credit:      0,
          discount:    so.discount_amount || 0,
          status:      so.status,
        })
      }
    })

    // Payments received (credit — customer paid us)
    payList.forEach(p => {
      const so = (soList || []).find(s => s.id === p.reference_id)
      events.push({
        date:        p.transaction_date || p.created_at,
        type:        'payment',
        ref:         so?.so_number || p.reference_label || '',
        description: `Payment — ${p.type?.replace('_payment', '') || 'cash'}`,
        debit:       0,
        credit:      parseFloat(p.amount || 0),
        status:      'paid',
      })
    })

    // Sales returns (credit — we owe customer a refund)
    returnList.forEach(ret => {
      const retTotal = (ret.sales_return_items || [])
        .reduce((s, i) => s + (i.quantity || 0) * (i.unit_price || 0), 0)
      const so = (soList || []).find(s => s.id === ret.so_id)
      events.push({
        date:        ret.created_at,
        type:        'return',
        ref:         ret.return_number,
        description: `Sales return — ${so?.so_number || ''}`,
        debit:       0,          // reduces what customer owes
        credit:      retTotal,   // credit note = reduces balance
        status:      ret.status,
      })
    })

    // Refunds paid out to customer (debit — cash left our business)
    refundTxList.forEach(tx => {
      events.push({
        date:        tx.transaction_date || tx.created_at,
        type:        'refund',
        ref:         tx.reference_label || '',
        description: tx.description || 'Refund to customer',
        debit:       parseFloat(tx.amount || 0),  // show as debit (we paid out)
        credit:      0,
        status:      'confirmed',
      })
    })

    events.sort((a, b) => new Date(a.date) - new Date(b.date))

    // Running balance (positive = customer owes us; negative = we owe customer)
    let balance = 0
    const withBal = events.map(ev => {
      balance += ev.debit - ev.credit
      return { ...ev, balance }
    })
    setRows(withBal)

    // Summary
    const totalInvoiced = (soList || [])
      .filter(s => s.status === 'confirmed')
      .reduce((s, r) => s + (r.grand_total || r.subtotal || 0), 0)
    const totalReturned  = returnList.reduce((s, r) =>
      s + (r.sales_return_items || []).reduce((ss, i) => ss + (i.quantity || 0) * (i.unit_price || 0), 0), 0)
    const totalPaid      = payList.filter(p => p.direction === 'in').reduce((s, p) => s + parseFloat(p.amount || 0), 0)
    const totalRefunded  = refundTxList.reduce((s, p) => s + parseFloat(p.amount || 0), 0)
    const outstanding    = totalInvoiced - totalReturned - totalPaid + totalRefunded

    setSummary({
      invoiced:    totalInvoiced,
      returned:    totalReturned,
      paid:        totalPaid,
      refunded:    totalRefunded,
      outstanding: outstanding,
      count:       (soList || []).filter(s => s.status === 'confirmed').length,
    })
    setLoading(false)
  }

  function exportCSV() {
    const h = ['Date','Type','Reference','Description','Debit (EGP)','Credit (EGP)','Balance (EGP)'].join(',')
    const dataRows = rows.map(r => [
      new Date(r.date).toLocaleDateString('en-GB'),
      r.type,
      `"${r.ref || ''}"`,
      `"${r.description || ''}"`,
      r.debit > 0 ? r.debit.toFixed(2) : '',
      r.credit > 0 ? r.credit.toFixed(2) : '',
      r.balance.toFixed(2),
    ].join(','))
    const blob = new Blob([[h, ...dataRows].join('\n')], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url
    a.download = `customer_ledger_${(customerName || customerId || '').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`
    a.click(); URL.revokeObjectURL(url)
  }

  // Type → display config
  function rowConfig(type) {
    return {
      invoice: { label:'Invoice',  bg:'',                textD:'text-red-600',   textC:'text-gray-300' },
      payment: { label:'Payment',  bg:'bg-green-50/20',  textD:'text-gray-300',  textC:'text-green-600' },
      return:  { label:'Return',   bg:'bg-amber-50/20',  textD:'text-gray-300',  textC:'text-amber-600' },
      refund:  { label:'Refund',   bg:'bg-purple-50/20', textD:'text-purple-600',textC:'text-gray-300' },
    }[type] || { label:type, bg:'', textD:'text-gray-600', textC:'text-gray-600' }
  }

  const BADGE_STYLES = {
    invoice: 'bg-blue-50 text-blue-700',
    payment: 'bg-green-50 text-green-700',
    return:  'bg-amber-50 text-amber-700',
    refund:  'bg-purple-50 text-purple-700',
  }

  if (loading) return <div className="text-xs text-gray-400 py-6 text-center">Loading ledger…</div>

  return (
    <div className="space-y-4">

      {/* KPI grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label:'Invoiced',    value:`EGP ${summary.invoiced.toLocaleString()}`,   cls:'' },
          { label:'Returned',   value:`EGP ${summary.returned.toLocaleString()}`,    cls:summary.returned>0?'text-amber-600':'' },
          { label:'Paid',       value:`EGP ${summary.paid.toLocaleString()}`,        cls:'text-green-600' },
          { label:'Refunded',   value:`EGP ${summary.refunded.toLocaleString()}`,    cls:summary.refunded>0?'text-purple-600':'' },
          { label:'Outstanding',value:`EGP ${Math.abs(summary.outstanding).toLocaleString()}`,
            cls: summary.outstanding > 0 ? 'text-red-600' : summary.outstanding < 0 ? 'text-purple-600' : 'text-green-600',
            sub: summary.outstanding > 0 ? 'Customer owes us' : summary.outstanding < 0 ? 'We owe customer' : 'Settled' },
        ].map(({ label, value, cls, sub }) => (
          <div key={label} className="bg-gray-50 rounded-lg p-3">
            <p className="text-[10px] text-gray-500 mb-1">{label}</p>
            <p className={`text-sm font-medium ${cls || 'text-gray-900'}`}>{value}</p>
            {sub && <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>}
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-[10px] text-gray-500">
        {['invoice','payment','return','refund'].map(t => (
          <span key={t} className="flex items-center gap-1.5">
            <span className={`px-1.5 py-0.5 rounded-full font-medium ${BADGE_STYLES[t]}`}>
              {rowConfig(t).label}
            </span>
            {t === 'invoice'  && 'customer owes us'}
            {t === 'payment'  && 'received from customer'}
            {t === 'return'   && 'credit note issued'}
            {t === 'refund'   && 'cash refund sent'}
          </span>
        ))}
      </div>

      <Card>
        <div className="p-3 border-b border-gray-100 flex items-center justify-between">
          <p className="text-xs font-medium text-gray-900">
            Transaction history{customerName ? ` — ${customerName}` : ''}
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
              {/* Opening row */}
              <tr className="border-b border-gray-100 bg-gray-50/50">
                <td className="px-3 py-2 text-gray-400 text-[10px] italic" colSpan={6}>Opening balance</td>
                <td className="px-3 py-2 text-right font-medium text-gray-700">0</td>
              </tr>

              {rows.length === 0 ? (
                <tr><td colSpan={7} className="px-3 py-6 text-center text-xs text-gray-400">No transactions yet</td></tr>
              ) : rows.map((row, i) => {
                const cfg = rowConfig(row.type)
                return (
                  <tr key={i} className={`border-b border-gray-100 hover:bg-gray-50 ${cfg.bg}`}>
                    <td className="px-3 py-2 text-gray-500 whitespace-nowrap">
                      {new Date(row.date).toLocaleDateString('en-GB')}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${BADGE_STYLES[row.type] || 'bg-gray-100 text-gray-600'}`}>
                        {cfg.label}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-medium text-gray-900">{row.ref}</td>
                    <td className="px-3 py-2 hidden sm:table-cell text-gray-600">
                      {row.description}
                      {row.discount > 0 && (
                        <span className="ml-1 text-amber-600 text-[10px]">(disc. EGP {row.discount.toLocaleString()})</span>
                      )}
                    </td>
                    <td className={`px-3 py-2 text-right font-medium ${cfg.textD}`}>
                      {row.debit > 0 ? row.debit.toLocaleString() : '—'}
                    </td>
                    <td className={`px-3 py-2 text-right font-medium ${cfg.textC}`}>
                      {row.credit > 0 ? row.credit.toLocaleString() : '—'}
                    </td>
                    <td className={`px-3 py-2 text-right font-medium
                      ${row.balance > 0 ? 'text-red-600' : row.balance < 0 ? 'text-purple-600' : 'text-green-600'}`}>
                      {row.balance.toLocaleString()}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">
          {rows.length} entries · Balance: <span className={`font-medium ${
            (rows[rows.length-1]?.balance||0) > 0 ? 'text-red-600' :
            (rows[rows.length-1]?.balance||0) < 0 ? 'text-purple-600' : 'text-green-600'
          }`}>{rows.length ? `EGP ${rows[rows.length-1].balance.toLocaleString()}` : 'EGP 0'}</span>
        </div>
      </Card>
    </div>
  )
}
