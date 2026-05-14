import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import {
  Plus, Trash2, X, AlertCircle, Edit2,
  Download, ChevronDown, ChevronUp, Eye, CreditCard
} from 'lucide-react'
import { usePurchaseOrders } from '../hooks/usePurchaseOrders'
import PaymentPanel from '../components/ui/PaymentPanel'
import { supabase } from '../lib/supabase'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'

const EMPTY_ITEM = { product_id:'', quantity:1, unit_cost:'' }
const BLANK_FORM  = { supplier_id:'', invoice_ref:'', expected_delivery:'', notes:'' }

function StatusPill({ status }) {
  const map = {
    draft:     'bg-gray-100  text-gray-600',
    submitted: 'bg-blue-50   text-blue-700',
    delivered: 'bg-green-50  text-green-700',
    cancelled: 'bg-red-50    text-red-700',
  }
  return (
    <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full capitalize ${map[status]||map.draft}`}>
      {status}
    </span>
  )
}

function PayBadge({ s }) {
  if (s==='paid')    return <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-green-50 text-green-700">✓ Paid</span>
  if (s==='partial') return <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700">◑ Partial</span>
  return                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-red-50   text-red-700  ">✕ Unpaid</span>
}

function exportCSV(orders) {
  const h=['PO #','Supplier','Date','Invoice Ref','Total (EGP)','Status','Payment','Notes'].join(',')
  const rows=orders.map(o=>{
    const total=(o.purchase_order_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_cost||0),0)
    return[o.po_number,`"${o.suppliers?.name||''}"`,new Date(o.created_at).toLocaleDateString('en-GB'),
      `"${o.invoice_ref||''}"`,total.toFixed(2),o.status,o.payment_status||'unpaid',`"${o.notes||''}"`].join(',')
  })
  const blob=new Blob([[h,...rows].join('\n')],{type:'text/csv'})
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a');a.href=url
  a.download=`purchase_orders_${new Date().toISOString().slice(0,10)}.csv`;a.click()
  URL.revokeObjectURL(url)
}

// View PO modal
function ViewPOModal({ order, onClose }) {
  if (!order) return null
  const items=order.purchase_order_items||[]
  const total=items.reduce((s,i)=>s+(i.quantity||0)*(i.unit_cost||0),0)
  const fmt=n=>`EGP ${Number(n||0).toLocaleString('en-EG',{minimumFractionDigits:2})}`
  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-5 border-b border-gray-100 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm font-bold text-gray-900">{order.po_number}</span>
              <StatusPill status={order.status}/>
              <PayBadge s={order.payment_status}/>
            </div>
            <p className="text-[11px] text-gray-500">
              {order.suppliers?.name||'—'} · {new Date(order.created_at).toLocaleDateString('en-GB')}
              {order.expected_delivery&&` · Expected: ${order.expected_delivery}`}
            </p>
            {order.invoice_ref&&<p className="text-[11px] text-blue-600 mt-0.5">Ref: {order.invoice_ref}</p>}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18}/></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {order.suppliers&&(
            <div className="bg-gray-50 rounded-xl p-3 grid grid-cols-2 gap-2">
              <div><p className="text-[10px] text-gray-400">Supplier</p><p className="text-xs font-medium text-gray-900">{order.suppliers.name}</p></div>
              {order.suppliers.contact_person&&<div><p className="text-[10px] text-gray-400">Contact</p><p className="text-xs text-gray-700">{order.suppliers.contact_person}</p></div>}
              {order.suppliers.email&&<div><p className="text-[10px] text-gray-400">Email</p><p className="text-xs text-gray-700">{order.suppliers.email}</p></div>}
            </div>
          )}
          <div>
            <p className="text-[11px] font-medium text-gray-700 mb-2">Order items ({items.length})</p>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">#</th>
                    <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Product</th>
                    <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Qty</th>
                    <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Unit cost</th>
                    <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item,i)=>{
                    const sub=(item.quantity||0)*(item.unit_cost||0)
                    return(
                      <tr key={i} className={`border-t border-gray-100 ${i%2===1?'bg-gray-50/50':''}`}>
                        <td className="px-3 py-2 text-gray-400">{i+1}</td>
                        <td className="px-3 py-2 font-medium text-gray-900">{item.products?.name_en||item.products?.name_ar||'—'}</td>
                        <td className="px-3 py-2 text-right text-gray-700">{item.quantity}</td>
                        <td className="px-3 py-2 text-right text-gray-700">{fmt(item.unit_cost)}</td>
                        <td className="px-3 py-2 text-right font-medium text-gray-900">{fmt(sub)}</td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="border-t-2 border-gray-200">
                  <tr><td colSpan={3}></td>
                    <td className="px-3 py-2 text-right text-[11px] font-medium text-gray-600">Total:</td>
                    <td className="px-3 py-2 text-right font-bold text-green-600">{fmt(total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          {order.notes&&<div className="bg-blue-50 rounded-xl px-3 py-2.5"><p className="text-[10px] text-blue-500 mb-0.5">Notes</p><p className="text-xs text-blue-800">{order.notes}</p></div>}
        </div>
        <div className="p-4 border-t border-gray-100 flex justify-end"><Button variant="default" size="md" onClick={onClose}>Close</Button></div>
      </div>
    </div>
  )
}

export default function PurchaseOrders() {
  const location    = useLocation()
  const preSupplier = location.state?.supplierId   || ''
  const preSupName  = location.state?.supplierName || ''

  const { orders, loading, error:fetchError, counts, createOrder, updateOrder, markDelivered, updateStatus, refetch } = usePurchaseOrders()

  const [suppliers, setSuppliers] = useState([])
  const [products,  setProducts]  = useState([])
  const [filter,    setFilter]    = useState('all')
  const [search,    setSearch]    = useState('')
  const [formMode,  setFormMode]  = useState(null)
  const [editId,    setEditId]    = useState(null)
  const [saving,    setSaving]    = useState(false)
  const [saveMsg,   setSaveMsg]   = useState('')
  const [error,     setError]     = useState('')
  const [form,      setForm]      = useState({...BLANK_FORM, supplier_id: preSupplier})
  const [items,     setItems]     = useState([{...EMPTY_ITEM}])
  const [expanded,  setExpanded]  = useState({})
  const [viewPO,    setViewPO]    = useState(null)

  useEffect(()=>{
    supabase.from('suppliers').select('id,name').then(({data})=>setSuppliers(data||[]))
    supabase.from('products').select('id,name_en,name_ar,sku,cost_price').order('name_en').then(({data})=>setProducts(data||[]))
    if(preSupplier) setFormMode('new')
  },[])

  const setF=(k,v)=>setForm(f=>({...f,[k]:v}))

  function setItem(idx,key,val){
    setItems(prev=>{
      const next=[...prev];next[idx]={...next[idx],[key]:val}
      if(key==='product_id'){const p=products.find(p=>p.id===val);if(p)next[idx].unit_cost=p.cost_price}
      return next
    })
  }

  const grandTotal=items.reduce((s,i)=>s+(parseFloat(i.unit_cost)||0)*(parseInt(i.quantity)||0),0)

  function openNewForm(){
    setForm({...BLANK_FORM,supplier_id:preSupplier});setItems([{...EMPTY_ITEM}])
    setError('');setSaveMsg('');setEditId(null);setFormMode('new')
  }

  function openEditForm(order){
    setForm({supplier_id:order.supplier_id||'',invoice_ref:order.invoice_ref||'',
      expected_delivery:order.expected_delivery||'',notes:order.notes||''})
    setItems(order.purchase_order_items?.length?order.purchase_order_items.map(i=>({
      product_id:i.product_id,quantity:i.quantity,unit_cost:i.unit_cost
    })):[{...EMPTY_ITEM}])
    setError('');setSaveMsg('');setEditId(order.id);setFormMode('edit')
    setTimeout(()=>document.getElementById('po-form')?.scrollIntoView({behavior:'smooth'}),100)
  }

  function resetForm(){setFormMode(null);setEditId(null);setForm({...BLANK_FORM});setItems([{...EMPTY_ITEM}]);setError('');setSaveMsg('')}

  async function handleSubmit(e,asDraft=false){
    e.preventDefault();setError('');setSaveMsg('')
    if(!form.supplier_id){setError('Please select a supplier.');return}
    const valid=items.filter(i=>i.product_id&&i.quantity&&i.unit_cost)
    if(!valid.length){setError('Add at least one complete item.');return}
    setSaving(true)
    const status=asDraft?'draft':'submitted'
    let resError
    if(formMode==='edit'&&editId)({error:resError}=await updateOrder(editId,{...form,status},valid))
    else({error:resError}=await createOrder({...form,status},valid))
    setSaving(false)
    if(resError){setError(`Failed: ${resError.message}`);return}
    setSaveMsg(formMode==='edit'?'Updated.':asDraft?'Draft saved.':'Order submitted.')
    if(formMode==='edit')setTimeout(resetForm,1800)
    else{setForm({...BLANK_FORM});setItems([{...EMPTY_ITEM}]);setTimeout(()=>setSaveMsg(''),4000)}
  }

  const filtered=orders.filter(o=>{
    const mf=filter==='all'||o.status===filter
    const ms=!search||(o.po_number||'').toLowerCase().includes(search.toLowerCase())||(o.suppliers?.name||'').toLowerCase().includes(search.toLowerCase())||(o.invoice_ref||'').toLowerCase().includes(search.toLowerCase())
    return mf&&ms
  })

  if(loading)return<div className="text-xs text-gray-400 py-8 text-center">Loading purchase orders…</div>

  return(
    <div className="space-y-4">

      {viewPO&&<ViewPOModal order={viewPO} onClose={()=>setViewPO(null)}/>}

      {fetchError&&(
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2">
          <AlertCircle size={13} className="text-red-500 flex-shrink-0 mt-0.5"/>
          <div>
            <p className="text-xs font-medium text-red-700">Could not load purchase orders</p>
            <p className="text-[11px] text-red-600">{fetchError}</p>
            <button onClick={refetch} className="mt-1 text-[10px] text-red-700 underline">Try again</button>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {[{key:'all',label:`All (${counts.all})`},{key:'draft',label:`Draft (${counts.draft})`},{key:'submitted',label:`Submitted (${counts.submitted})`},{key:'delivered',label:`Delivered (${counts.delivered})`},{key:'cancelled',label:`Cancelled (${counts.cancelled})`}]
          .map(({key,label})=>(
          <button key={key} onClick={()=>setFilter(key)}
            className={`h-7 px-3 rounded-lg text-xs border transition-colors ${filter===key?'bg-primary text-white border-primary':'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
            {label}
          </button>
        ))}
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search PO #, supplier or ref…"
          className="h-7 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary ml-1"/>
        <button onClick={()=>exportCSV(filtered)}
          className="h-7 px-2.5 text-[10px] border border-gray-200 rounded-lg bg-white text-gray-600 hover:bg-gray-50 flex items-center gap-1">
          <Download size={11}/> CSV
        </button>
        {formMode!=='new'&&(
          <Button variant="primary" size="md" onClick={openNewForm}>
            <Plus size={12}/> New purchase order
          </Button>
        )}
      </div>

      {/* Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="w-6 px-2"></th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">PO #</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Supplier</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Date</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden md:table-cell">Total (EGP)</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Status</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Payment</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length===0?(
                <tr><td colSpan={8} className="px-3 py-8 text-center text-xs text-gray-400">
                  {orders.length===0?'No purchase orders yet.':'No orders match the filter.'}
                </td></tr>
              ):filtered.map(o=>{
                const total=(o.purchase_order_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_cost||0),0)
                const isEditing=editId===o.id
                const isExp=expanded[o.id]
                return(
                  <>
                    <tr key={o.id} className={`border-b border-gray-100 hover:bg-gray-50 ${isEditing?'bg-blue-50/40':''}`}>
                      <td className="px-2 py-2.5">
                        <button onClick={()=>setExpanded(p=>({...p,[o.id]:!p[o.id]}))}
                          className="text-gray-400 hover:text-gray-600">
                          {isExp?<ChevronUp size={12}/>:<ChevronDown size={12}/>}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-gray-900">{o.po_number}</td>
                      <td className="px-3 py-2.5 text-gray-700">{o.suppliers?.name||'—'}</td>
                      <td className="px-3 py-2.5 hidden sm:table-cell text-gray-500">
                        {new Date(o.created_at).toLocaleDateString('en-GB')}
                      </td>
                      <td className="px-3 py-2.5 hidden md:table-cell font-medium text-gray-900">
                        {total>0?`EGP ${total.toLocaleString()}`:'—'}
                      </td>
                      <td className="px-3 py-2.5"><StatusPill status={o.status}/></td>
                      <td className="px-3 py-2.5"><PayBadge s={o.payment_status||'unpaid'}/></td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1 flex-wrap">
                          <button onClick={()=>setViewPO(o)}
                            className="h-6 px-1.5 text-[10px] border border-purple-200 rounded bg-purple-50 text-purple-700 hover:bg-purple-100 flex items-center gap-1">
                            <Eye size={9}/> View
                          </button>
                          {['draft','submitted'].includes(o.status)&&(
                            <button onClick={()=>openEditForm(o)}
                              className={`h-6 px-1.5 text-[10px] border rounded flex items-center gap-1 ${isEditing?'border-blue-400 bg-blue-100 text-blue-800':'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'}`}>
                              <Edit2 size={9}/>{isEditing?'Editing…':'Edit'}
                            </button>
                          )}
                          {/* Fix 7: Payment button for PO */}
                          {o.status!=='cancelled'&&(
                            <button onClick={()=>setExpanded(p=>({...p,[o.id]:true}))}
                              className="h-6 px-1.5 text-[10px] border border-teal-200 rounded bg-teal-50 text-teal-700 hover:bg-teal-100 flex items-center gap-1">
                              <CreditCard size={9}/> Payment
                            </button>
                          )}
                          {o.status==='draft'&&<Button variant="default" size="sm" onClick={()=>updateStatus(o.id,'submitted')}>Submit</Button>}
                          {o.status==='submitted'&&<Button variant="primary" size="sm" onClick={()=>markDelivered(o.id)}>Mark delivered</Button>}
                          {['draft','submitted'].includes(o.status)&&<Button variant="default" size="sm" onClick={()=>updateStatus(o.id,'cancelled')}>Cancel</Button>}
                        </div>
                      </td>
                    </tr>
                    {/* Fix 7: PaymentPanel for PO — writes to cash_transactions */}
                    {isExp&&(
                      <tr key={`pay-${o.id}`}>
                        <td colSpan={8} className="px-4 pb-3 bg-gray-50/50">
                          <PaymentPanel
                            referenceType="purchase_order"
                            referenceId={o.id}
                            referenceLabel={o.po_number}
                            partyName={o.suppliers?.name||''}
                            totalAmount={total}
                            onPaymentSaved={()=>refetch()}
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
          {filtered.length} of {orders.length} purchase orders
        </div>
      </Card>

      {/* Form */}
      {formMode&&(
        <Card id="po-form">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-xs font-medium text-gray-900">
              {formMode==='edit'?`Edit — ${orders.find(o=>o.id===editId)?.po_number||''}`:'New purchase order'}
            </h3>
            <Button variant="ghost" size="sm" onClick={resetForm}><X size={12}/> Close</Button>
          </div>
          <form className="p-4 space-y-4" onSubmit={handleSubmit}>
            {saveMsg&&<div className="bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-[11px] text-green-700">✓ {saveMsg}</div>}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Supplier *</label>
                <select value={form.supplier_id} onChange={e=>setF('supplier_id',e.target.value)} required
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary">
                  <option value="">— Select supplier —</option>
                  {suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Supplier invoice # (ref.)</label>
                <input value={form.invoice_ref} onChange={e=>setF('invoice_ref',e.target.value)}
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/>
              </div>
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Expected delivery</label>
                <input type="date" value={form.expected_delivery} onChange={e=>setF('expected_delivery',e.target.value)}
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/>
              </div>
              <div className="md:col-span-3">
                <label className="block text-[11px] text-gray-500 mb-1">Notes</label>
                <input value={form.notes} onChange={e=>setF('notes',e.target.value)}
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] font-medium text-gray-700">Order items</p>
                <Button type="button" variant="ghost" size="sm" onClick={()=>setItems(p=>[...p,{...EMPTY_ITEM}])}>
                  <Plus size={11}/> Add item
                </Button>
              </div>
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Product</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-16">Qty</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-28">Unit cost (EGP)</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-28">Subtotal</th>
                      <th className="w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item,idx)=>{
                      const sub=(parseFloat(item.unit_cost)||0)*(parseInt(item.quantity)||0)
                      return(
                        <tr key={idx} className="border-t border-gray-100">
                          <td className="px-2 py-1.5">
                            <select value={item.product_id||''} onChange={e=>setItem(idx,'product_id',e.target.value)}
                              className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs bg-white focus:outline-none">
                              <option value="">— Select —</option>
                              {products.map(p=><option key={p.id} value={p.id}>{p.name_en}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-1.5"><input type="number" min="1" value={item.quantity} onChange={e=>setItem(idx,'quantity',e.target.value)} className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs text-center focus:outline-none"/></td>
                          <td className="px-2 py-1.5"><input type="number" min="0" step="0.01" value={item.unit_cost} onChange={e=>setItem(idx,'unit_cost',e.target.value)} className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs focus:outline-none"/></td>
                          <td className="px-2 py-1.5 font-medium text-gray-900">EGP {sub.toLocaleString()}</td>
                          <td className="px-1 py-1.5">{items.length>1&&<button type="button" onClick={()=>setItems(p=>p.filter((_,i)=>i!==idx))} className="text-red-400 hover:text-red-600 p-1"><Trash2 size={11}/></button>}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end mt-2 px-3 py-2 bg-gray-50 rounded-lg">
                <span className="text-xs text-gray-500">Order total: <span className="text-sm font-medium text-green-600 ml-2">EGP {grandTotal.toLocaleString()}</span></span>
              </div>
            </div>
            {error&&<div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-700"><AlertCircle size={12}/>{error}</div>}
            <div className="flex gap-2">
              {formMode!=='edit'&&<Button type="button" variant="default" size="md" disabled={saving} onClick={e=>handleSubmit(e,true)}>{saving?'Saving…':'Save as draft'}</Button>}
              <Button type="submit" variant="primary" size="md" disabled={saving} className="flex-1">
                {saving?'Saving…':formMode==='edit'?'Save changes':'Submit order'}
              </Button>
              {formMode==='edit'&&<Button type="button" variant="default" size="md" onClick={resetForm}>Cancel</Button>}
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
