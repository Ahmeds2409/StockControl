import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import {
  Plus, Trash2, Edit2, CheckCircle, XCircle, RotateCcw,
  Truck, Download, Printer, FileDown,
  ChevronDown, ChevronUp, CreditCard, AlertTriangle, X
} from 'lucide-react'
import { PDFDownloadLink, pdf } from '@react-pdf/renderer'
import { useSalesOrders, calcDiscount } from '../hooks/useSalesOrders'
import { useCustomers } from '../hooks/useCustomers'
import { supabase } from '../lib/supabase'
import PaymentPanel from '../components/ui/PaymentPanel'
import { InvoicePDF } from '../components/pdf/InvoicePDF'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'

const EMPTY_ITEM = { product_id:'', quantity:1, unit_price:'', cost_price:'' }

function Pill({ label, color }) {
  const s={green:'bg-green-50 text-green-700',red:'bg-red-50 text-red-700',amber:'bg-amber-50 text-amber-700',blue:'bg-blue-50 text-blue-700',gray:'bg-gray-100 text-gray-500'}
  return <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap ${s[color]||s.gray}`}>{label}</span>
}
function SBadge({s}){return s==='confirmed'?<Pill label="Confirmed" color="blue"/>:s==='cancelled'?<Pill label="Cancelled" color="red"/>:<Pill label="Draft" color="gray"/>}
function DelBadge({s}){return s==='delivered'?<Pill label="Delivered" color="green"/>:<Pill label="Pending" color="amber"/>}
function PayBadge({s}){return s==='paid'?<Pill label="✓ Paid" color="green"/>:s==='partial'?<Pill label="◑ Partial" color="amber"/>:<Pill label="✕ Unpaid" color="red"/>}

const CM={blue:'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100',red:'border-red-200 bg-red-50 text-red-700 hover:bg-red-100',amber:'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100',green:'border-green-200 bg-green-50 text-green-700 hover:bg-green-100',purple:'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100',teal:'border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100',gray:'border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100'}
function AB({icon,label,color='gray',onClick,title,disabled}){
  return <button onClick={onClick} title={title||label} disabled={disabled} className={`h-6 px-1.5 text-[10px] border rounded flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-50 ${CM[color]}`}>{icon} {label}</button>
}

function exportCSV(orders) {
  const h=['Invoice #','Customer','Date','Items','Subtotal','Discount','Total','Status','Delivery','Payment'].join(',')
  const rows=orders.map(o=>{const sub=(o.sales_order_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0);return[o.so_number,`"${o.customers?.name||''}"`,new Date(o.created_at).toLocaleDateString('en-GB'),(o.sales_order_items||[]).length,(o.subtotal||sub).toFixed(2),(o.discount_amount||0).toFixed(2),(o.grand_total||sub).toFixed(2),o.status,o.delivery_status||'pending',o.payment_status||'unpaid'].join(',')})
  const blob=new Blob([[h,...rows].join('\n')],{type:'text/csv'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`invoices_${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(url)
}

// Build PDF document element
function buildPDF(o, lang) {
  const items = o.sales_order_items || []
  return (
    <InvoicePDF
      invoice={{ ...o, invoice_number: o.so_number }}
      items={items}
      customer={o.customers || {}}
      lang={lang}
      paymentStatus={o.payment_status || 'unpaid'}
      discountAmount={o.discount_amount || 0}
      grandTotal={o.grand_total || items.reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0)}
    />
  )
}

export default function SalesOrders() {
  const location  = useLocation()
  const preselect = location.state?.customerId || ''

  const { orders, loading, counts, createOrder, updateOrder, confirmOrder, updateStatus, updateDeliveryStatus, updatePaymentStatus, refetch } = useSalesOrders()
  const { customers } = useCustomers()

  const [products,     setProducts]    = useState([])
  const [filter,       setFilter]      = useState('all')
  const [search,       setSearch]      = useState('')
  const [showForm,     setShowForm]    = useState(!!preselect)
  const [editOrder,    setEditOrder]   = useState(null)
  const [saving,       setSaving]      = useState(false)
  const [error,        setError]       = useState('')
  const [nextSo,       setNextSo]      = useState('SO-....')
  const [toast,        setToast]       = useState(null)
  const [pdfLangs,     setPdfLangs]    = useState({})  // per-row lang toggle
  const [printing,     setPrinting]    = useState(null) // so_id being printed
  const [expanded,     setExpanded]    = useState({})
  const [stockWarn,    setStockWarn]   = useState(null)
  // Success banner after create — holds { so, order } so we can offer print/pdf
  const [createdBanner,setCreatedBanner] = useState(null)

  const [form, setForm] = useState({ customer_id:'', invoice_ref:'', expected_delivery:'', notes:'', discount_type:'none', discount_value:0 })
  const [items, setItems] = useState([{...EMPTY_ITEM}])

  useEffect(() => {
    supabase.from('products').select('id,name_en,name_ar,sku,sale_price,cost_price,quantity').order('name_en').then(({data})=>setProducts(data||[]))
    refreshNextSo()
  }, [])

  async function refreshNextSo() {
    const {data}=await supabase.from('sales_orders').select('so_number').order('created_at',{ascending:false}).limit(1)
    if(data?.length){const l=parseInt(data[0].so_number.replace('SO-',''))||0;setNextSo(`SO-${String(l+1).padStart(4,'0')}`)}else setNextSo('SO-0001')
  }

  function showToast(msg,type='success'){setToast({msg,type});setTimeout(()=>setToast(null),4000)}
  const setF=(k,v)=>setForm(f=>({...f,[k]:v}))
  const getLang=id=>pdfLangs[id]||'en'
  const setLang=(id,l)=>setPdfLangs(p=>({...p,[id]:l}))

  function setItem(idx,key,val){
    setItems(prev=>{const next=[...prev];next[idx]={...next[idx],[key]:val};if(key==='product_id'){const p=products.find(p=>p.id===val);if(p){next[idx].unit_price=p.sale_price;next[idx].cost_price=p.cost_price}}return next})
  }

  function openEdit(order) {
    setEditOrder(order);setShowForm(false);setCreatedBanner(null)
    setForm({customer_id:order.customer_id||'',invoice_ref:order.invoice_ref||'',expected_delivery:order.expected_delivery||'',notes:order.notes||'',discount_type:order.discount_type||'none',discount_value:order.discount_value||0})
    setItems(order.sales_order_items?.length?order.sales_order_items.map(i=>({product_id:i.product_id||'',quantity:i.quantity||1,unit_price:i.unit_price||'',cost_price:i.cost_price||''})):[{...EMPTY_ITEM}])
    setError('')
    window.scrollTo({top:document.body.scrollHeight,behavior:'smooth'})
  }

  function resetForm() {
    setShowForm(false);setEditOrder(null)
    setForm({customer_id:'',invoice_ref:'',expected_delivery:'',notes:'',discount_type:'none',discount_value:0})
    setItems([{...EMPTY_ITEM}]);setError('');refreshNextSo()
  }

  async function handleSubmit(e) {
    e.preventDefault();setError('')
    if(!form.customer_id){setError('Please select a customer.');return}
    if(items.some(i=>!i.product_id||!i.quantity||!i.unit_price)){setError('All rows need a product, quantity and price.');return}
    setSaving(true)
    let err, so
    if(editOrder)({error:err}=await updateOrder(editOrder.id,{...form,status:'draft'},items))
    else({data:so,error:err}=await createOrder({...form,status:'draft'},items))
    setSaving(false)
    if(err){setError(err.message);return}
    if(!editOrder&&so){
      // Show success banner with print/pdf options
      // Fetch the full order with items and customer
      const {data:fullSO}=await supabase.from('sales_orders').select(`*,customers(id,name,email,phone,address),sales_order_items(id,quantity,unit_price,cost_price,products(id,name_en,name_ar,sku))`).eq('id',so.id).single()
      setCreatedBanner(fullSO||{...so,...form})
    }
    if(editOrder) showToast('Invoice updated')
    resetForm()
  }

  async function handleConfirm(orderId) {
    const {error:err,stockWarnings}=await confirmOrder(orderId)
    if(err){showToast('Error: '+err.message,'error');return}
    if(stockWarnings?.length){setStockWarn({id:orderId,warnings:stockWarnings});return}
    showToast('Invoice confirmed — stock deducted')
  }

  async function handlePrint(o) {
    setPrinting(o.id)
    try {
      const blob = await pdf(buildPDF(o, getLang(o.id))).toBlob()
      const url  = URL.createObjectURL(blob)
      const iframe = document.createElement('iframe')
      iframe.style.display='none'; iframe.src=url; document.body.appendChild(iframe)
      iframe.onload=()=>{ iframe.contentWindow.print(); setTimeout(()=>{ document.body.removeChild(iframe); URL.revokeObjectURL(url) },3000) }
    } catch(e){ console.error(e) } finally { setPrinting(null) }
  }

  const {grandTotal:fTotal,discountAmount:fDiscount,subtotal:fSubtotal}=calcDiscount(items,form.discount_type,form.discount_value)
  const fProfit=items.reduce((s,i)=>s+((parseFloat(i.unit_price)||0)-(parseFloat(i.cost_price)||0))*(parseInt(i.quantity)||0),0)

  const filtered=orders.filter(o=>{
    const mf=filter==='all'||o.status===filter
    const ms=!search||(o.so_number||'').toLowerCase().includes(search.toLowerCase())||(o.customers?.name||'').toLowerCase().includes(search.toLowerCase())
    return mf&&ms
  })

  if(loading) return <div className="text-xs text-gray-400 py-8 text-center">Loading invoices…</div>

  return(
    <div className="space-y-4">

      {toast&&<div className={`fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg ${toast.type==='error'?'bg-red-600 text-white':'bg-green-600 text-white'}`}>{toast.msg}</div>}

      {/* Stock warning modal */}
      {stockWarn&&(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="bg-white rounded-xl shadow-xl p-5 max-w-sm w-full mx-4">
            <div className="flex items-center gap-2 mb-3"><AlertTriangle size={16} className="text-amber-500"/><p className="text-sm font-medium">Insufficient stock</p></div>
            <div className="space-y-1 mb-4">{stockWarn.warnings.map((w,i)=><div key={i} className="flex justify-between text-xs bg-red-50 px-3 py-1.5 rounded"><span>{w.name}</span><span className="text-red-600 font-medium">Need {w.required}, have {w.available}</span></div>)}</div>
            <div className="flex gap-2">
              <Button variant="default" size="md" className="flex-1" onClick={()=>setStockWarn(null)}>Cancel</Button>
              <Button variant="primary" size="md" className="flex-1" onClick={async()=>{await supabase.from('sales_orders').update({status:'confirmed'}).eq('id',stockWarn.id);setStockWarn(null);refetch();showToast('Confirmed (stock may go negative)','error')}}>Confirm anyway</Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Success banner after creating invoice ── */}
      {createdBanner&&(
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-green-800">
              ✓ Invoice <span className="font-bold">{createdBanner.so_number||'new'}</span> created for {createdBanner.customers?.name||'customer'}
            </p>
            <p className="text-[11px] text-green-600 mt-0.5 mb-2">
              Total: EGP {(createdBanner.grand_total||(createdBanner.sales_order_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0)).toLocaleString()}
            </p>
            <div className="flex gap-2">
              <button onClick={()=>handlePrint(createdBanner)} disabled={printing===createdBanner.id}
                className="h-7 px-2.5 text-[11px] border border-green-300 rounded-lg bg-white text-green-700 hover:bg-green-100 flex items-center gap-1.5 transition-colors">
                <Printer size={12}/> {printing===createdBanner.id?'Preparing…':'Print'}
              </button>
              <PDFDownloadLink document={buildPDF(createdBanner,'en')} fileName={`invoice-${createdBanner.so_number||'new'}-en.pdf`}>
                {({loading:pl})=>(
                  <span className="h-7 px-2.5 text-[11px] border border-green-300 rounded-lg bg-white text-green-700 hover:bg-green-100 flex items-center gap-1.5 cursor-pointer transition-colors">
                    <FileDown size={12}/> {pl?'…':'PDF (EN)'}
                  </span>
                )}
              </PDFDownloadLink>
              <PDFDownloadLink document={buildPDF(createdBanner,'ar')} fileName={`invoice-${createdBanner.so_number||'new'}-ar.pdf`}>
                {({loading:pl})=>(
                  <span className="h-7 px-2.5 text-[11px] border border-green-300 rounded-lg bg-white text-green-700 hover:bg-green-100 flex items-center gap-1.5 cursor-pointer transition-colors">
                    <FileDown size={12}/> {pl?'…':'PDF (AR)'}
                  </span>
                )}
              </PDFDownloadLink>
            </div>
          </div>
          <button onClick={()=>setCreatedBanner(null)} className="text-green-400 hover:text-green-600 flex-shrink-0"><X size={14}/></button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {[{key:'all',label:`All (${counts.all})`},{key:'draft',label:`Draft (${counts.draft})`},{key:'confirmed',label:`Confirmed (${counts.confirmed})`},{key:'cancelled',label:`Cancelled (${counts.cancelled})`}].map(({key,label})=>(
          <button key={key} onClick={()=>setFilter(key)} className={`h-7 px-3 rounded-lg text-xs border transition-colors ${filter===key?'bg-primary text-white border-primary':'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>{label}</button>
        ))}
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search invoice # or customer…" className="h-7 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary ml-1"/>
        <AB icon={<Download size={12}/>} label="Export CSV" onClick={()=>exportCSV(filtered)}/>
        {!showForm&&!editOrder&&<Button variant="primary" size="md" onClick={()=>setShowForm(true)}><Plus size={12}/> New invoice</Button>}
      </div>

      {/* Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="w-6 px-2"></th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Invoice #</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Customer</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Date</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden md:table-cell">Total</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Status</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Delivery</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Payment</th>
                {/* Lang toggle for PDF */}
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden lg:table-cell">Lang</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length===0?(<tr><td colSpan={10} className="px-3 py-8 text-center text-xs text-gray-400">No invoices found</td></tr>):
              filtered.map(o=>{
                const sub=(o.sales_order_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0)
                const total=o.grand_total||sub
                const isDelivered=o.delivery_status==='delivered'
                const lang=getLang(o.id)
                const isExp=expanded[o.id]
                return(
                  <>
                    <tr key={o.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-2 py-2.5"><button onClick={()=>setExpanded(p=>({...p,[o.id]:!p[o.id]}))} className="text-gray-400 hover:text-gray-600">{isExp?<ChevronUp size={12}/>:<ChevronDown size={12}/>}</button></td>
                      <td className="px-3 py-2.5 font-medium text-gray-900">{o.so_number}</td>
                      <td className="px-3 py-2.5 text-gray-700">{o.customers?.name||'—'}</td>
                      <td className="px-3 py-2.5 hidden sm:table-cell text-gray-500">{new Date(o.created_at).toLocaleDateString('en-GB')}</td>
                      <td className="px-3 py-2.5 hidden md:table-cell font-medium text-gray-900">
                        EGP {total.toLocaleString()}
                        {o.discount_amount>0&&<span className="ml-1 text-[10px] text-amber-600">(−{o.discount_amount.toLocaleString()})</span>}
                      </td>
                      <td className="px-3 py-2.5"><SBadge s={o.status}/></td>
                      <td className="px-3 py-2.5"><DelBadge s={o.delivery_status||'pending'}/></td>
                      <td className="px-3 py-2.5"><PayBadge s={o.payment_status||'unpaid'}/></td>
                      {/* Lang toggle — EN/AR for PDF */}
                      <td className="px-3 py-2.5 hidden lg:table-cell">
                        <div className="flex gap-0.5">
                          {['en','ar'].map(l=>(
                            <button key={l} onClick={()=>setLang(o.id,l)}
                              className={`h-5 px-1.5 rounded text-[10px] border transition-colors ${lang===l?'bg-primary text-white border-primary':'bg-white text-gray-500 border-gray-200'}`}>
                              {l.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1 flex-wrap">
                          {o.status!=='cancelled'&&<AB icon={<Edit2 size={9}/>} label="Edit" color="blue" onClick={()=>openEdit(o)}/>}
                          {o.status==='draft'&&<AB icon={<CheckCircle size={9}/>} label="Confirm" color="green" onClick={()=>handleConfirm(o.id)}/>}
                          {o.status==='confirmed'&&<AB icon={<RotateCcw size={9}/>} label="Unconfirm" color="amber" onClick={()=>updateStatus(o.id,'draft')}/>}
                          {o.status==='confirmed'&&(!isDelivered?<AB icon={<Truck size={9}/>} label="Deliver" color="purple" onClick={()=>updateDeliveryStatus(o.id,'delivered')}/>:<AB icon={<Truck size={9}/>} label="Undeliver" color="amber" onClick={()=>updateDeliveryStatus(o.id,'pending')}/>)}
                          {o.status==='confirmed'&&<AB icon={<CreditCard size={9}/>} label="Payment" color="teal" onClick={()=>setExpanded(p=>({...p,[o.id]:true}))}/>}
                          {['draft','confirmed'].includes(o.status)&&<AB icon={<XCircle size={9}/>} label="Cancel" color="red" onClick={()=>updateStatus(o.id,'cancelled')}/>}
                          {/* Print button */}
                          <AB
                            icon={<Printer size={9}/>}
                            label={printing===o.id?'…':'Print'}
                            color="gray"
                            disabled={printing===o.id}
                            onClick={()=>handlePrint(o)}
                          />
                          {/* PDF download */}
                          <PDFDownloadLink document={buildPDF(o,lang)} fileName={`invoice-${o.so_number}-${lang}.pdf`}>
                            {({loading:pl,url})=>(
                              <span className={`h-6 px-1.5 text-[10px] border rounded flex items-center gap-1 transition-colors cursor-pointer ${CM.gray}`}>
                                <FileDown size={9}/>{pl?'…':'PDF'}
                              </span>
                            )}
                          </PDFDownloadLink>
                        </div>
                      </td>
                    </tr>
                    {/* Payment panel */}
                    {isExp&&(
                      <tr key={`pay-${o.id}`}>
                        <td colSpan={10} className="px-4 pb-3 bg-gray-50/50">
                          <PaymentPanel referenceType="sales_order" referenceId={o.id} referenceLabel={o.so_number} partyName={o.customers?.name||''} totalAmount={total} onPaymentSaved={()=>refetch()}/>
                        </td>
                      </tr>
                    )}
                  </>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">{filtered.length} invoices</div>
      </Card>

      {/* New / Edit form */}
      {(showForm||editOrder)&&(
        <Card>
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-xs font-medium text-gray-900">{editOrder?`Edit ${editOrder.so_number}`:`New invoice — ${nextSo}`}</h3>
            <Button variant="ghost" size="sm" onClick={resetForm}>✕ Close</Button>
          </div>
          <form className="p-4 space-y-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Customer *</label>
                <select value={form.customer_id} onChange={e=>setF('customer_id',e.target.value)} required className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary">
                  <option value="">— Select customer —</option>
                  {customers.filter(c=>c.is_active!==false).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><label className="block text-[11px] text-gray-500 mb-1">Reference</label><input value={form.invoice_ref} onChange={e=>setF('invoice_ref',e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/></div>
              <div><label className="block text-[11px] text-gray-500 mb-1">Expected delivery</label><input type="date" value={form.expected_delivery} onChange={e=>setF('expected_delivery',e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/></div>
              <div className="md:col-span-3"><label className="block text-[11px] text-gray-500 mb-1">Notes</label><input value={form.notes} onChange={e=>setF('notes',e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/></div>
            </div>

            {/* Line items */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] font-medium text-gray-700">Invoice items</p>
                <Button type="button" variant="ghost" size="sm" onClick={()=>setItems(p=>[...p,{...EMPTY_ITEM}])}><Plus size={11}/> Add item</Button>
              </div>
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Product</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-16">Qty</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-28">Price (EGP)</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-28">Subtotal</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-24">Profit</th>
                      <th className="w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item,idx)=>{
                      const sub=(parseFloat(item.unit_price)||0)*(parseInt(item.quantity)||0)
                      const profit=((parseFloat(item.unit_price)||0)-(parseFloat(item.cost_price)||0))*(parseInt(item.quantity)||0)
                      const prod=products.find(p=>p.id===item.product_id)
                      const overSt=prod&&parseInt(item.quantity)>(prod.quantity||0)
                      return(
                        <tr key={idx} className={`border-t border-gray-100 ${overSt?'bg-red-50/30':''}`}>
                          <td className="px-2 py-1.5"><select value={item.product_id||''} onChange={e=>setItem(idx,'product_id',e.target.value)} className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs bg-white focus:outline-none"><option value="">— Select —</option>{products.map(p=><option key={p.id} value={p.id}>{p.name_en} (stock: {p.quantity})</option>)}</select></td>
                          <td className="px-2 py-1.5"><input type="number" min="1" value={item.quantity} onChange={e=>setItem(idx,'quantity',e.target.value)} className={`w-full h-7 border rounded-md px-2 text-xs text-center focus:outline-none ${overSt?'border-red-300':'border-gray-200'}`}/></td>
                          <td className="px-2 py-1.5"><input type="number" min="0" step="0.01" value={item.unit_price} onChange={e=>setItem(idx,'unit_price',e.target.value)} className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs focus:outline-none"/></td>
                          <td className="px-2 py-1.5 font-medium text-gray-900">EGP {sub.toLocaleString()}</td>
                          <td className={`px-2 py-1.5 font-medium ${profit>=0?'text-green-600':'text-red-500'}`}>EGP {profit.toLocaleString()}</td>
                          <td className="px-1 py-1.5">{items.length>1&&<button type="button" onClick={()=>setItems(p=>p.filter((_,i)=>i!==idx))} className="text-red-400 hover:text-red-600 p-1"><Trash2 size={11}/></button>}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Discount */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
              <p className="text-[11px] font-medium text-amber-800">Discount</p>
              <div className="flex items-center gap-2">
                <div className="flex gap-1">{[{v:'none',l:'None'},{v:'percent',l:'%'},{v:'fixed',l:'EGP'}].map(opt=><button key={opt.v} type="button" onClick={()=>setF('discount_type',opt.v)} className={`h-7 px-2.5 rounded-lg text-xs border transition-colors ${form.discount_type===opt.v?'bg-amber-600 text-white border-amber-600':'bg-white text-gray-600 border-gray-200'}`}>{opt.l}</button>)}</div>
                {form.discount_type!=='none'&&<input type="number" min="0" step="0.01" value={form.discount_value} onChange={e=>setF('discount_value',e.target.value)} className="w-24 h-7 border border-amber-300 rounded-lg px-2.5 text-xs focus:outline-none bg-white"/>}
              </div>
              <div className="flex items-center gap-4 text-[11px] pt-1 border-t border-amber-200">
                <span className="text-gray-600">Subtotal: <strong>EGP {fSubtotal.toLocaleString()}</strong></span>
                {fDiscount>0&&<span className="text-amber-700">Discount: <strong>− EGP {fDiscount.toLocaleString()}</strong></span>}
                <span className="ml-auto text-green-700 font-medium">Total: EGP {fTotal.toLocaleString()}</span>
                <span className="text-gray-500">Profit: <span className={fProfit-fDiscount>=0?'text-green-600':'text-red-500'}>EGP {(fProfit-fDiscount).toLocaleString()}</span></span>
              </div>
            </div>

            {error&&<p className="text-[11px] text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

            <div className="flex gap-2">
              <Button type="submit" variant="primary" size="md" disabled={saving} className="flex-1">
                {saving?'Saving…':editOrder?'Save changes':'Create invoice'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
