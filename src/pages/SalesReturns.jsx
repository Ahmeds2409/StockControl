import { useState, useEffect } from 'react'
import { Plus, X, Download, ChevronDown, ChevronUp, CreditCard } from 'lucide-react'
import { supabase } from '../lib/supabase'
import PaymentPanel from '../components/ui/PaymentPanel'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'

function Pill({ label, color }) {
  const s = { green:'bg-green-50 text-green-700', amber:'bg-amber-50 text-amber-700',
               red:'bg-red-50 text-red-700', gray:'bg-gray-100 text-gray-500' }
  return <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full ${s[color]||s.gray}`}>{label}</span>
}

function RefundBadge({ paidTotal, total }) {
  if (!total) return null
  if (paidTotal >= total - 0.01) return <Pill label="✓ Refunded" color="green"/>
  if (paidTotal > 0)              return <Pill label="◑ Partial"  color="amber"/>
  return                                  <Pill label="Pending"    color="gray"/>
}

const fmt = n => `EGP ${Number(n||0).toLocaleString('en-EG',{minimumFractionDigits:2,maximumFractionDigits:2})}`

function exportCSV(returns) {
  const h = ['Return #','Invoice #','Customer','Date','Items','Credit (EGP)','Status'].join(',')
  const rows = returns.map(r => [
    r.return_number, r.sales_orders?.so_number||'',
    `"${r.sales_orders?.customers?.name||''}"`,
    new Date(r.created_at).toLocaleDateString('en-GB'),
    (r.sales_return_items||[]).length,
    (r.sales_return_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0).toFixed(2),
    r.status,
  ].join(','))
  const blob = new Blob([[h,...rows].join('\n')],{type:'text/csv'})
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href=url; a.download=`sales_returns_${new Date().toISOString().slice(0,10)}.csv`; a.click()
  URL.revokeObjectURL(url)
}

// ── Create Return modal ───────────────────────────────────────
function CreateReturnModal({ onClose, onCreated }) {
  const [step,      setStep]      = useState(1)
  const [invoices,  setInvoices]  = useState([])
  const [selInv,    setSelInv]    = useState(null)
  const [items,     setItems]     = useState([])
  const [reason,    setReason]    = useState('')
  const [notes,     setNotes]     = useState('')
  const [saving,    setSaving]    = useState(false)
  const [error,     setError]     = useState('')
  const [invSearch, setInvSearch] = useState('')

  useEffect(() => {
    supabase.from('sales_orders')
      .select(`id, so_number, created_at, customers(id,name),
        sales_order_items(id,quantity,unit_price,cost_price,
          products(id,name_en,name_ar,sku))`)
      .eq('status','confirmed')
      .order('created_at',{ascending:false})
      .then(({data})=>setInvoices(data||[]))
  },[])

  function selectInvoice(inv) {
    setSelInv(inv)
    setItems((inv.sales_order_items||[]).map(i=>({...i,returnQty:0})))
    setStep(2)
  }

  const totalCredit = items.reduce((s,i)=>s+(i.returnQty||0)*(i.unit_price||0),0)
  const hasItems    = items.some(i=>i.returnQty>0)

  async function getNextNumber() {
    const {data} = await supabase.from('sales_returns').select('return_number').order('created_at',{ascending:false}).limit(1)
    if (data?.length) return `SR-${String(parseInt(data[0].return_number.replace('SR-',''))||0)+1}`.replace(/SR-(\d+)/,(_,n)=>`SR-${n.padStart(4,'0')}`)
    return 'SR-0001'
  }

  async function handleConfirm() {
    if (!hasItems) { setError('Select at least one item to return.'); return }
    setSaving(true); setError('')
    const return_number = await getNextNumber()

    const {data:ret, error:retErr} = await supabase.from('sales_returns')
      .insert([{return_number, so_id:selInv.id, reason, notes, status:'draft'}]).select().single()
    if (retErr) { setError(retErr.message); setSaving(false); return }

    const lineItems = items.filter(i=>i.returnQty>0).map(i=>({
      return_id:  ret.id,
      product_id: i.products?.id||i.product_id,
      quantity:   i.returnQty, unit_price: i.unit_price, so_item_id: i.id,
    }))
    const {error:liErr} = await supabase.from('sales_return_items').insert(lineItems)
    if (liErr) { setError(liErr.message); setSaving(false); return }

    const {error:confErr} = await supabase.rpc('confirm_sales_return',{p_return_id:ret.id})
    if (confErr) {
      // Fallback
      for (const item of lineItems) {
        const {data:prod} = await supabase.from('products').select('quantity').eq('id',item.product_id).single()
        if (prod) await supabase.from('products').update({quantity:(prod.quantity||0)+item.quantity}).eq('id',item.product_id)
      }
      await supabase.from('cash_transactions').insert([{
        transaction_date: new Date().toISOString().slice(0,10),
        type:'customer_payment', direction:'out', amount:totalCredit,
        description:`Customer refund — ${selInv.customers?.name} (${selInv.so_number})`,
        reference_type:'sales_return', reference_id:ret.id, reference_label:return_number,
        customer_name:selInv.customers?.name||'',
      }])
      await supabase.from('sales_returns').update({status:'confirmed'}).eq('id',ret.id)
    }

    setSaving(false)
    onCreated({...ret, return_number, sales_orders:{so_number:selInv.so_number, customers:{name:selInv.customers?.name}}})
  }

  const filtInvoices = invoices.filter(inv =>
    !invSearch ||(inv.so_number||'').toLowerCase().includes(invSearch.toLowerCase())||(inv.customers?.name||'').toLowerCase().includes(invSearch.toLowerCase()))

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-900">New sales return</p>
            <p className="text-[11px] text-gray-500 mt-0.5">{step===1?'Step 1 — select the original invoice':`Step 2 — select items · ${selInv?.so_number}`}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={17}/></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {step===1&&(
            <div className="space-y-3">
              <input value={invSearch} onChange={e=>setInvSearch(e.target.value)} placeholder="Search invoice # or customer…"
                className="w-full h-8 border border-gray-200 rounded-lg px-3 text-xs bg-white focus:outline-none focus:border-primary"/>
              <div className="border border-gray-200 rounded-xl overflow-hidden max-h-80 overflow-y-auto">
                {filtInvoices.length===0?<p className="px-4 py-6 text-center text-xs text-gray-400">No confirmed invoices</p>
                :filtInvoices.map(inv=>{
                  const total=(inv.sales_order_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0)
                  return(<button key={inv.id} type="button" onClick={()=>selectInvoice(inv)}
                    className="w-full flex items-center justify-between px-4 py-3 border-b border-gray-100 hover:bg-gray-50 text-left">
                    <div><p className="text-xs font-medium text-gray-900">{inv.so_number}</p><p className="text-[10px] text-gray-500">{inv.customers?.name} · {new Date(inv.created_at).toLocaleDateString('en-GB')}</p></div>
                    <span className="text-xs font-medium text-gray-700 flex-shrink-0">{fmt(total)}</span>
                  </button>)
                })}
              </div>
            </div>
          )}
          {step===2&&(
            <div className="space-y-4">
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200"><tr>
                    <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Product</th>
                    <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Invoiced</th>
                    <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Return qty</th>
                    <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Credit</th>
                  </tr></thead>
                  <tbody>
                    {items.map((item,i)=>{
                      const credit=(item.returnQty||0)*(item.unit_price||0)
                      return(<tr key={i} className={`border-b border-gray-100 ${item.returnQty>0?'bg-amber-50/30':''}`}>
                        <td className="px-3 py-2.5"><p className="font-medium text-gray-900">{item.products?.name_en||'—'}</p><p className="text-[10px] text-gray-400">EGP {(item.unit_price||0).toLocaleString()}/unit</p></td>
                        <td className="px-3 py-2.5 text-right text-gray-600">{item.quantity}</td>
                        <td className="px-3 py-2.5 text-right">
                          <input type="number" min="0" max={item.quantity} value={item.returnQty||''} placeholder="0"
                            onChange={e=>{ const v=Math.min(parseInt(e.target.value)||0,item.quantity); setItems(prev=>prev.map((it,idx)=>idx===i?{...it,returnQty:v}:it)) }}
                            className="w-16 h-6 border border-gray-200 rounded px-2 text-xs text-center focus:outline-none focus:border-primary"/>
                        </td>
                        <td className={`px-3 py-2.5 text-right font-medium ${credit>0?'text-amber-600':'text-gray-400'}`}>{credit>0?fmt(credit):'—'}</td>
                      </tr>)
                    })}
                  </tbody>
                  <tfoot className="border-t-2 border-gray-200 bg-gray-50"><tr>
                    <td colSpan={3} className="px-3 py-2 text-xs font-medium text-gray-600 text-right">Total credit note:</td>
                    <td className="px-3 py-2 text-right font-bold text-amber-700">{fmt(totalCredit)}</td>
                  </tr></tfoot>
                </table>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-gray-600 mb-1">Reason *</label>
                  <select value={reason} onChange={e=>setReason(e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none">
                    <option value="">— Select —</option>
                    <option value="wrong_item">Wrong item</option>
                    <option value="defective">Defective / damaged</option>
                    <option value="not_as_described">Not as described</option>
                    <option value="customer_changed_mind">Customer changed mind</option>
                    <option value="excess_quantity">Excess quantity</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-gray-600 mb-1">Notes</label>
                  <input value={notes} onChange={e=>setNotes(e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/>
                </div>
              </div>
              <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 text-[11px] text-blue-700 space-y-0.5">
                <p>✓ Stock restored &nbsp;✓ Customer ledger updated &nbsp;✓ Cash ledger (refund OUT) written</p>
                <p>You can then record additional partial refunds using the Payment button on each row.</p>
              </div>
              {error&&<p className="text-[11px] text-red-500">{error}</p>}
            </div>
          )}
        </div>
        <div className="p-4 border-t border-gray-100 flex gap-2">
          {step===2&&<Button variant="default" size="md" onClick={()=>setStep(1)}>← Back</Button>}
          <Button variant="default" size="md" onClick={onClose} className={step===1?'flex-1':''}>Cancel</Button>
          {step===2&&<Button variant="primary" size="md" disabled={saving||!hasItems||!reason} className="flex-1" onClick={handleConfirm}>{saving?'Processing…':'Confirm return'}</Button>}
        </div>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────
export default function SalesReturns() {
  const [returns,  setReturns]  = useState([])
  const [loading,  setLoading]  = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [toast,    setToast]    = useState(null)
  const [filter,   setFilter]   = useState('all')
  const [expanded, setExpanded] = useState({})  // { returnId: true }
  // Track refund totals per return (loaded lazily by PaymentPanel)
  const [paidTotals, setPaidTotals] = useState({})

  useEffect(()=>{ load() },[])

  async function load() {
    setLoading(true)
    const {data} = await supabase.from('sales_returns')
      .select(`*, sales_orders(so_number, customers(name)),
        sales_return_items(id,quantity,unit_price,products(name_en,name_ar,sku))`)
      .order('created_at',{ascending:false})
    setReturns(data||[])
    setLoading(false)
  }

  function showToast(msg) { setToast(msg); setTimeout(()=>setToast(null),3500) }
  function toggleExpand(id) { setExpanded(p=>({...p,[id]:!p[id]})) }

  async function handleCancel(id) {
    await supabase.from('sales_returns').update({status:'cancelled'}).eq('id',id)
    load()
  }

  const filtered = returns.filter(r => filter==='all'||r.status===filter)

  if (loading) return <div className="text-xs text-gray-400 py-8 text-center">Loading sales returns…</div>

  return (
    <div className="space-y-4">

      {toast&&<div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg bg-green-600 text-white">{toast}</div>}
      {showForm&&<CreateReturnModal onClose={()=>setShowForm(false)}
        onCreated={ret=>{ setShowForm(false); showToast(`${ret.return_number} created — stock restored`); load() }}/>}

      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-[11px] text-amber-800 space-y-0.5">
        <p><strong>Sales returns / credit notes</strong></p>
        <p>Create a return → stock restored + initial refund written to Cash. Use the Payment button per row to record additional partial refunds.</p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex gap-1">
          {[{k:'all',l:`All (${returns.length})`},{k:'confirmed',l:`Confirmed (${returns.filter(r=>r.status==='confirmed').length})`},{k:'cancelled',l:`Cancelled (${returns.filter(r=>r.status==='cancelled').length})`}].map(({k,l})=>(
            <button key={k} onClick={()=>setFilter(k)}
              className={`h-7 px-3 rounded-lg text-xs border transition-colors ${filter===k?'bg-primary text-white border-primary':'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>{l}</button>
          ))}
        </div>
        <button onClick={()=>exportCSV(filtered)}
          className="h-7 px-2.5 text-[10px] border border-gray-200 rounded-lg bg-white text-gray-600 hover:bg-gray-50 flex items-center gap-1">
          <Download size={11}/> CSV
        </button>
        <Button variant="primary" size="md" className="ml-auto" onClick={()=>setShowForm(true)}>
          <Plus size={12}/> New return
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="w-6 px-2"></th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Return #</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Invoice</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Customer</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Date</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Credit (EGP)</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Status</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Refund</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length===0?(
                <tr><td colSpan={9} className="px-3 py-8 text-center text-xs text-gray-400">No returns yet</td></tr>
              ):filtered.map(r=>{
                const credit=(r.sales_return_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0)
                const isExp=expanded[r.id]
                return(
                  <>
                    <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-2 py-2.5">
                        <button onClick={()=>toggleExpand(r.id)} className="text-gray-400 hover:text-gray-600">
                          {isExp?<ChevronUp size={12}/>:<ChevronDown size={12}/>}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-amber-700">{r.return_number}</td>
                      <td className="px-3 py-2.5 text-blue-700">{r.sales_orders?.so_number||'—'}</td>
                      <td className="px-3 py-2.5 text-gray-700">{r.sales_orders?.customers?.name||'—'}</td>
                      <td className="px-3 py-2.5 hidden sm:table-cell text-gray-500">{new Date(r.created_at).toLocaleDateString('en-GB')}</td>
                      <td className="px-3 py-2.5 text-right font-medium text-amber-700">{fmt(credit)}</td>
                      <td className="px-3 py-2.5">
                        {r.status==='confirmed'?<Pill label="✓ Confirmed" color="green"/>
                        :r.status==='cancelled'?<Pill label="Cancelled" color="red"/>
                        :<Pill label="Draft" color="gray"/>}
                      </td>
                      <td className="px-3 py-2.5">
                        <RefundBadge paidTotal={paidTotals[r.id]||0} total={credit}/>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1">
                          {/* Payment button — opens panel */}
                          {r.status==='confirmed'&&(
                            <button onClick={()=>setExpanded(p=>({...p,[r.id]:true}))}
                              title="Record refund"
                              className="h-6 px-1.5 text-[10px] border border-teal-200 rounded bg-teal-50
                                         text-teal-700 hover:bg-teal-100 flex items-center gap-1">
                              <CreditCard size={9}/> Payment
                            </button>
                          )}
                          {r.status==='draft'&&(
                            <button onClick={()=>handleCancel(r.id)}
                              className="h-6 px-1.5 text-[10px] border border-red-200 rounded bg-red-50 text-red-700 hover:bg-red-100 flex items-center gap-1">
                              <X size={9}/> Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Payment panel row */}
                    {isExp&&(
                      <tr key={`pay-${r.id}`}>
                        <td colSpan={9} className="px-4 pb-3 bg-gray-50/50">
                          <PaymentPanel
                            referenceType="sales_return"
                            referenceId={r.id}
                            referenceLabel={r.return_number}
                            partyName={r.sales_orders?.customers?.name||''}
                            totalAmount={credit}
                            onPaymentSaved={() => {
                              // Update local paid total for badge
                              supabase.from('cash_transactions').select('amount')
                                .eq('reference_type','sales_return').eq('reference_id',r.id)
                                .then(({data})=>{
                                  const total=(data||[]).reduce((s,p)=>s+parseFloat(p.amount||0),0)
                                  setPaidTotals(prev=>({...prev,[r.id]:total}))
                                })
                            }}
                          />
                        </td>
                      </tr>
                    )}
                  </>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">
          {filtered.length} returns · Total credit: {fmt(filtered.reduce((s,r)=>s+(r.sales_return_items||[]).reduce((ss,i)=>ss+(i.quantity||0)*(i.unit_price||0),0),0))}
        </div>
      </Card>
    </div>
  )
}
