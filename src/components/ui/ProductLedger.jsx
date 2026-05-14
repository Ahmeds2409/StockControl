import { useState, useEffect } from 'react'
import { Download } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import Card from './Card'

const REASON_LABELS = {
  physical_count:'Physical count', damage:'Damage', theft:'Theft / loss',
  expiry:'Expiry', correction:'Correction', other:'Adjustment',
}

export default function ProductLedger({ productId, productName }) {
  const [rows,    setRows]    = useState([])
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState({
    totalIn:0, totalOut:0, currentStock:0, totalValueOut:0, totalReturned:0,
  })

  useEffect(() => { if (productId) load() }, [productId])

  async function load() {
    setLoading(true)

    // 1. Sales order items (stock OUT on confirmed invoices)
    const { data: soRaw } = await supabase
      .from('sales_order_items')
      .select(`id, quantity, unit_price, cost_price, so_id,
        sales_orders(id, so_number, created_at, status, customers(name))`)
      .eq('product_id', productId)
    const soItems = (soRaw||[]).filter(i => i.sales_orders?.status === 'confirmed')

    // 2. Purchase order items (stock IN on delivered POs)
    const { data: poRaw } = await supabase
      .from('purchase_order_items')
      .select(`id, quantity, unit_cost, po_id,
        purchase_orders(id, po_number, created_at, status, suppliers(name))`)
      .eq('product_id', productId)
    const poItems = (poRaw||[]).filter(i => i.purchase_orders?.status === 'delivered')

    // 3. Sales return items (stock IN — returned by customer)
    const { data: srRaw } = await supabase
      .from('sales_return_items')
      .select(`id, quantity, unit_price, return_id,
        sales_returns(id, return_number, created_at, status, so_id,
          sales_orders(so_number, customers(name)))`)
      .eq('product_id', productId)
    const srItems = (srRaw||[]).filter(i => i.sales_returns?.status === 'confirmed')

    // 4. Purchase return items (stock OUT — returned to supplier)
    const { data: prRaw } = await supabase
      .from('purchase_return_items')
      .select(`id, quantity, unit_cost, return_id,
        purchase_returns(id, return_number, created_at, status, po_id,
          purchase_orders(po_number, suppliers(name)))`)
      .eq('product_id', productId)
    const prItems = (prRaw||[]).filter(i => i.purchase_returns?.status === 'confirmed')

    // 5. Stock adjustments
    const { data: adjRaw } = await supabase
      .from('stock_adjustments')
      .select('id, qty_before, qty_after, reason, notes, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: true })

    // Build events
    const events = []

    // Stock OUT — invoices
    soItems.forEach(item => {
      const so = item.sales_orders; if (!so) return
      events.push({
        date: so.created_at, type:'out', source:'invoice',
        ref: so.so_number, party: so.customers?.name || '—',
        qty: item.quantity, unit_price: item.unit_price,
        value: (item.quantity||0)*(item.unit_price||0), id:`so-${item.id}`,
      })
    })

    // Stock IN — GRNs
    poItems.forEach(item => {
      const po = item.purchase_orders; if (!po) return
      events.push({
        date: po.created_at, type:'in', source:'grn',
        ref: po.po_number, party: po.suppliers?.name || '—',
        qty: item.quantity, unit_price: item.unit_cost,
        value: (item.quantity||0)*(item.unit_cost||0), id:`po-${item.id}`,
      })
    })

    // Stock IN — sales returns (customer returned goods to us)
    srItems.forEach(item => {
      const ret = item.sales_returns; if (!ret) return
      events.push({
        date: ret.created_at, type:'in', source:'sales_return',
        ref: ret.return_number,
        party: ret.sales_orders?.customers?.name || '—',
        qty: item.quantity, unit_price: item.unit_price,
        value: (item.quantity||0)*(item.unit_price||0), id:`sr-${item.id}`,
      })
    })

    // Stock OUT — purchase returns (we returned goods to supplier)
    prItems.forEach(item => {
      const ret = item.purchase_returns; if (!ret) return
      events.push({
        date: ret.created_at, type:'out', source:'purchase_return',
        ref: ret.return_number,
        party: ret.purchase_orders?.suppliers?.name || '—',
        qty: item.quantity, unit_price: item.unit_cost,
        value: (item.quantity||0)*(item.unit_cost||0), id:`pr-${item.id}`,
      })
    })

    // Manual adjustments
    ;(adjRaw||[]).forEach(adj => {
      const delta = (adj.qty_after||0) - (adj.qty_before||0)
      if (delta === 0) return
      events.push({
        date: adj.created_at, type: delta>0?'in':'out', source:'adjustment',
        ref: REASON_LABELS[adj.reason]||'Adjustment',
        party: adj.notes || '—',
        qty: Math.abs(delta), unit_price: 0, value: 0, id:`adj-${adj.id}`,
      })
    })

    events.sort((a,b) => new Date(a.date) - new Date(b.date))

    let stockBal = 0
    const withBal = events.map(ev => {
      stockBal += ev.type==='in' ? ev.qty : -ev.qty
      return { ...ev, stock_balance: stockBal }
    })
    setRows(withBal)

    const totalIn         = withBal.filter(r=>r.type==='in').reduce((s,r)=>s+r.qty,0)
    const totalOut        = withBal.filter(r=>r.type==='out').reduce((s,r)=>s+r.qty,0)
    const totalValueOut   = withBal.filter(r=>r.type==='out'&&r.source==='invoice').reduce((s,r)=>s+r.value,0)
    const totalReturned   = srItems.reduce((s,i)=>s+(i.quantity||0),0)
    setSummary({ totalIn, totalOut, currentStock:totalIn-totalOut, totalValueOut, totalReturned })
    setLoading(false)
  }

  function exportCSV() {
    const h = ['Date','Direction','Source','Reference','Party','Qty','Value (EGP)','Stock Balance'].join(',')
    const dataRows = rows.map(r=>[
      new Date(r.date).toLocaleDateString('en-GB'),
      r.type==='in'?'IN':'OUT', r.source,
      `"${r.ref||''}"`, `"${r.party||''}"`,
      r.qty, (r.value||0).toFixed(2), r.stock_balance,
    ].join(','))
    const blob = new Blob([[h,...dataRows].join('\n')],{type:'text/csv'})
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href=url
    a.download=`product_ledger_${(productName||productId||'').replace(/\s+/g,'_')}_${new Date().toISOString().slice(0,10)}.csv`
    a.click(); URL.revokeObjectURL(url)
  }

  // Source display config
  const SOURCE_CFG = {
    invoice:         { label:'↓ Invoice',        bg:'bg-red-100 text-red-700'    },
    grn:             { label:'↑ GRN',             bg:'bg-green-100 text-green-700' },
    sales_return:    { label:'↑ Sales Return',    bg:'bg-amber-100 text-amber-700' },
    purchase_return: { label:'↓ Purchase Return', bg:'bg-blue-100 text-blue-700'   },
    adjustment:      { label:'Adjustment',         bg:'bg-purple-100 text-purple-700'},
  }

  if (loading) return (
    <div className="text-xs text-gray-400 py-6 text-center">Loading product ledger…</div>
  )

  return (
    <div className="space-y-4">

      {/* KPI */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label:'Received (IN)',        value:`${summary.totalIn} units`,           cls:'text-green-600' },
          { label:'Sold (OUT)',           value:`${summary.totalOut} units`,          cls:'text-red-600'   },
          { label:'Customer returns',     value:`${summary.totalReturned} units`,     cls:summary.totalReturned>0?'text-amber-600':'' },
          { label:'Net stock (calc)',     value:`${summary.currentStock} units`,
            cls:summary.currentStock>0?'text-gray-900':'text-red-600' },
          { label:'Total invoice revenue',value:`EGP ${summary.totalValueOut.toLocaleString()}`, cls:'' },
        ].map(({label,value,cls})=>(
          <div key={label} className="bg-gray-50 rounded-lg p-3">
            <p className="text-[10px] text-gray-500 mb-1">{label}</p>
            <p className={`text-sm font-medium ${cls||'text-gray-900'}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-3 flex-wrap text-[10px]">
        {Object.entries(SOURCE_CFG).map(([k,v])=>(
          <span key={k} className={`px-2 py-0.5 rounded-full font-medium ${v.bg}`}>{v.label}</span>
        ))}
      </div>

      <Card>
        <div className="p-3 border-b border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-900">
              Stock movements{productName?` — ${productName}`:''}
            </p>
            <p className="text-[10px] text-gray-400 mt-0.5">
              GRNs · Invoices · Returns (sales & purchase) · Adjustments
            </p>
          </div>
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
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden md:table-cell">Party</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Qty</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500 hidden md:table-cell">Value (EGP)</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Stock</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-gray-100 bg-gray-50/60">
                <td className="px-3 py-2 text-[10px] text-gray-400 italic" colSpan={6}>Opening balance</td>
                <td className="px-3 py-2 text-right font-medium text-gray-600">0</td>
              </tr>
              {rows.length===0?(
                <tr><td colSpan={7} className="px-3 py-8 text-center text-xs text-gray-400">
                  No stock movements found for this product.
                </td></tr>
              ):rows.map((row,i)=>{
                const cfg = SOURCE_CFG[row.source]||{label:row.source,bg:'bg-gray-100 text-gray-600'}
                return(
                  <tr key={row.id||i} className={`border-b border-gray-100 hover:bg-gray-50 transition-colors
                    ${row.source==='adjustment'?'bg-purple-50/10':row.type==='in'?'bg-green-50/15':'bg-red-50/10'}`}>
                    <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">{new Date(row.date).toLocaleDateString('en-GB')}</td>
                    <td className="px-3 py-2.5"><span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${cfg.bg}`}>{cfg.label}</span></td>
                    <td className="px-3 py-2.5 font-medium text-blue-700">{row.ref}</td>
                    <td className="px-3 py-2.5 text-gray-600 hidden md:table-cell">{row.party}</td>
                    <td className={`px-3 py-2.5 text-right font-bold ${row.type==='in'?'text-green-600':'text-red-600'}`}>
                      {row.type==='in'?'+':'−'}{row.qty}
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-600 hidden md:table-cell">
                      {row.value>0?`EGP ${row.value.toLocaleString()}`:'—'}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-bold ${row.stock_balance>0?'text-gray-900':'text-red-600'}`}>
                      {row.stock_balance}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">
          <span className="text-green-600 font-medium">{rows.filter(r=>r.type==='in').length} IN moves</span>
          {' · '}
          <span className="text-red-600 font-medium">{rows.filter(r=>r.type==='out').length} OUT moves</span>
          {rows.filter(r=>r.source==='adjustment').length>0&&(<> · <span className="text-purple-600 font-medium">{rows.filter(r=>r.source==='adjustment').length} adjustments</span></>)}
          {rows.filter(r=>r.source==='sales_return').length>0&&(<> · <span className="text-amber-600 font-medium">{rows.filter(r=>r.source==='sales_return').length} customer returns</span></>)}
          {rows.filter(r=>r.source==='purchase_return').length>0&&(<> · <span className="text-blue-600 font-medium">{rows.filter(r=>r.source==='purchase_return').length} supplier returns</span></>)}
        </div>
      </Card>
    </div>
  )
}
