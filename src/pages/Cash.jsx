import { useState, useMemo, useEffect } from 'react'
import {
  Plus, Download, Settings, X, Edit2, Trash2,
  TrendingUp, TrendingDown, DollarSign, Search, AlertTriangle,
  Users, Truck, FileText, ShoppingCart, Eye
} from 'lucide-react'
import { useCash } from '../hooks/useCash'
import { supabase } from '../lib/supabase'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'

const fmt     = n => `EGP ${Number(n||0).toLocaleString('en-EG',{minimumFractionDigits:2,maximumFractionDigits:2})}`
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-GB') : '—'

function InOutBadge({ direction }) {
  return direction==='in'
    ? <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">↑ IN</span>
    : <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">↓ OUT</span>
}

// ── View Invoice modal (opened from Ref link) ─────────────────
function ViewInvoiceModal({ soId, onClose }) {
  const [order,   setOrder]   = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(()=>{
    supabase.from('sales_orders')
      .select(`*, customers(id,name,email,phone,address),
        sales_order_items(id,quantity,unit_price,cost_price,products(id,name_en,name_ar,sku))`)
      .eq('id',soId).single()
      .then(({data})=>{ setOrder(data); setLoading(false) })
  },[soId])

  if (loading) return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl p-8 text-xs text-gray-400">Loading…</div>
    </div>
  )
  if (!order) return null

  const items    = order.sales_order_items||[]
  const subtotal = items.reduce((s,i)=>s+(i.quantity||0)*(i.unit_price||0),0)
  const discount = order.discount_amount||0
  const total    = order.grand_total||subtotal
  const pSt      = order.payment_status||'unpaid'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-5 border-b border-gray-100 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <FileText size={14} className="text-primary"/>
              <span className="text-sm font-bold text-gray-900">{order.so_number}</span>
              <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${order.status==='confirmed'?'bg-blue-50 text-blue-700':'bg-gray-100 text-gray-600'}`}>{order.status}</span>
              <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${pSt==='paid'?'bg-green-50 text-green-700':pSt==='partial'?'bg-amber-50 text-amber-700':'bg-red-50 text-red-700'}`}>
                {pSt==='paid'?'✓ Paid':pSt==='partial'?'◑ Partial':'✕ Unpaid'}
              </span>
            </div>
            <p className="text-[11px] text-gray-500">{order.customers?.name||'—'} · {new Date(order.created_at).toLocaleDateString('en-GB')}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18}/></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {order.customers&&(
            <div className="bg-gray-50 rounded-xl p-3 grid grid-cols-2 gap-2">
              <div><p className="text-[10px] text-gray-400">Customer</p><p className="text-xs font-medium text-gray-900">{order.customers.name}</p></div>
              {order.customers.phone&&<div><p className="text-[10px] text-gray-400">Phone</p><p className="text-xs text-gray-700">{order.customers.phone}</p></div>}
              {order.customers.email&&<div><p className="text-[10px] text-gray-400">Email</p><p className="text-xs text-gray-700">{order.customers.email}</p></div>}
              {order.customers.address&&<div><p className="text-[10px] text-gray-400">Address</p><p className="text-xs text-gray-700">{order.customers.address}</p></div>}
            </div>
          )}

          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">#</th>
                  <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Product</th>
                  <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Qty</th>
                  <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Price</th>
                  <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item,i)=>{
                  const sub=(item.quantity||0)*(item.unit_price||0)
                  return(
                    <tr key={i} className={`border-t border-gray-100 ${i%2===1?'bg-gray-50/50':''}`}>
                      <td className="px-3 py-2 text-gray-400">{i+1}</td>
                      <td className="px-3 py-2 font-medium text-gray-900">{item.products?.name_en||item.products?.name_ar||'—'}</td>
                      <td className="px-3 py-2 text-right text-gray-700">{item.quantity}</td>
                      <td className="px-3 py-2 text-right text-gray-700">{fmt(item.unit_price)}</td>
                      <td className="px-3 py-2 text-right font-medium text-gray-900">{fmt(sub)}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot className="border-t-2 border-gray-200">
                {discount>0&&(
                  <>
                    <tr><td colSpan={3}/><td className="px-3 py-1.5 text-right text-[11px] text-gray-500">Subtotal:</td><td className="px-3 py-1.5 text-right font-medium text-gray-700">{fmt(subtotal)}</td></tr>
                    <tr><td colSpan={3}/><td className="px-3 py-1.5 text-right text-[11px] text-amber-600">Discount:</td><td className="px-3 py-1.5 text-right font-medium text-amber-600">— {fmt(discount)}</td></tr>
                  </>
                )}
                <tr><td colSpan={3}/><td className="px-3 py-2 text-right text-[11px] font-medium text-gray-600">Total:</td><td className="px-3 py-2 text-right font-bold text-green-600 text-sm">{fmt(total)}</td></tr>
              </tfoot>
            </table>
          </div>
          {order.notes&&<div className="bg-blue-50 rounded-xl px-3 py-2.5"><p className="text-[10px] text-blue-500 mb-0.5">Notes</p><p className="text-xs text-blue-800">{order.notes}</p></div>}
        </div>
        <div className="p-4 border-t border-gray-100 flex justify-end"><Button variant="default" size="md" onClick={onClose}>Close</Button></div>
      </div>
    </div>
  )
}

// ── View PO modal (opened from Ref link) ──────────────────────
function ViewPOModal({ poId, onClose }) {
  const [order,   setOrder]   = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(()=>{
    supabase.from('purchase_orders')
      .select(`*, suppliers(id,name,contact_person,email,phone),
        purchase_order_items(id,quantity,unit_cost,products(id,name_en,name_ar,sku))`)
      .eq('id',poId).single()
      .then(({data})=>{ setOrder(data); setLoading(false) })
  },[poId])

  if (loading) return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl p-8 text-xs text-gray-400">Loading…</div>
    </div>
  )
  if (!order) return null

  const items = order.purchase_order_items||[]
  const total = items.reduce((s,i)=>s+(i.quantity||0)*(i.unit_cost||0),0)
  const pSt   = order.payment_status||'unpaid'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-5 border-b border-gray-100 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ShoppingCart size={14} className="text-primary"/>
              <span className="text-sm font-bold text-gray-900">{order.po_number}</span>
              <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full capitalize ${order.status==='delivered'?'bg-green-50 text-green-700':order.status==='submitted'?'bg-blue-50 text-blue-700':'bg-gray-100 text-gray-600'}`}>{order.status}</span>
              <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${pSt==='paid'?'bg-green-50 text-green-700':pSt==='partial'?'bg-amber-50 text-amber-700':'bg-red-50 text-red-700'}`}>
                {pSt==='paid'?'✓ Paid':pSt==='partial'?'◑ Partial':'✕ Unpaid'}
              </span>
            </div>
            <p className="text-[11px] text-gray-500">{order.suppliers?.name||'—'} · {new Date(order.created_at).toLocaleDateString('en-GB')}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18}/></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {order.suppliers&&(
            <div className="bg-gray-50 rounded-xl p-3 grid grid-cols-2 gap-2">
              <div><p className="text-[10px] text-gray-400">Supplier</p><p className="text-xs font-medium text-gray-900">{order.suppliers.name}</p></div>
              {order.suppliers.contact_person&&<div><p className="text-[10px] text-gray-400">Contact</p><p className="text-xs text-gray-700">{order.suppliers.contact_person}</p></div>}
              {order.suppliers.email&&<div><p className="text-[10px] text-gray-400">Email</p><p className="text-xs text-gray-700">{order.suppliers.email}</p></div>}
              {order.invoice_ref&&<div><p className="text-[10px] text-gray-400">Inv. ref.</p><p className="text-xs font-medium text-blue-600">{order.invoice_ref}</p></div>}
            </div>
          )}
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
                <tr><td colSpan={3}/><td className="px-3 py-2 text-right text-[11px] font-medium text-gray-600">Total:</td><td className="px-3 py-2 text-right font-bold text-green-600">{fmt(total)}</td></tr>
              </tfoot>
            </table>
          </div>
          {order.notes&&<div className="bg-blue-50 rounded-xl px-3 py-2.5"><p className="text-[10px] text-blue-500 mb-0.5">Notes</p><p className="text-xs text-blue-800">{order.notes}</p></div>}
        </div>
        <div className="p-4 border-t border-gray-100 flex justify-end"><Button variant="default" size="md" onClick={onClose}>Close</Button></div>
      </div>
    </div>
  )
}

// ── Settings modal ────────────────────────────────────────────
function SettingsModal({ settings, onSave, onClose }) {
  const [balance, setBalance] = useState(settings.opening_balance??0)
  const [date,    setDate]    = useState(settings.opening_date||new Date().toISOString().slice(0,10))
  const [saving,  setSaving]  = useState(false)
  const [done,    setDone]    = useState(false)
  async function handleSave(e) {
    e.preventDefault(); setSaving(true); await onSave(balance, date); setSaving(false); setDone(true); setTimeout(onClose,800)
  }
  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center"><Settings size={15} className="text-primary"/></div>
            <div><p className="text-sm font-medium text-gray-900">Cash Settings</p><p className="text-[10px] text-gray-500">Set opening balance</p></div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={16}/></button>
        </div>
        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1.5">Opening balance (EGP) *</label>
            <input type="number" step="0.01" value={balance} onChange={e=>setBalance(e.target.value)} className="w-full h-9 border border-gray-200 rounded-lg px-3 text-sm focus:outline-none focus:border-primary" required/>
            <p className="text-[10px] text-gray-400 mt-1">Negative = overdraft</p>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1.5">Opening date *</label>
            <input type="date" value={date} onChange={e=>setDate(e.target.value)} className="w-full h-9 border border-gray-200 rounded-lg px-3 text-sm focus:outline-none focus:border-primary" required/>
          </div>
          <Button type="submit" variant="primary" size="md" disabled={saving||done} className="w-full">{done?'✓ Saved!':saving?'Saving…':'Save opening balance'}</Button>
        </form>
      </div>
    </div>
  )
}

// ── Register Payment modal (multi-step) ───────────────────────
function RegisterPaymentModal({ onAdd, onClose }) {
  const [direction, setDirection] = useState(null)
  const [subType,   setSubType]   = useState(null)
  const [customers, setCustomers] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [cusSearch, setCusSearch] = useState('')
  const [supSearch, setSupSearch] = useState('')
  const [selected,  setSelected]  = useState(null)
  const [invoices,  setInvoices]  = useState([])
  const [pos,       setPos]       = useState([])
  const [selInv,    setSelInv]    = useState(null)
  const [selPO,     setSelPO]     = useState(null)
  const [amount,    setAmount]    = useState('')
  const [payDate,   setPayDate]   = useState(new Date().toISOString().slice(0,10))
  const [description,setDescription]=useState('')
  const [saving,    setSaving]    = useState(false)
  const [error,     setError]     = useState('')

  useEffect(()=>{
    supabase.from('customers').select('id,name,phone,email').eq('is_active',true).order('name').then(({data})=>setCustomers(data||[]))
    supabase.from('suppliers').select('id,name,phone').eq('is_active',true).order('name').then(({data})=>setSuppliers(data||[]))
  },[])

  useEffect(()=>{
    if(!selected||subType!=='customer') return
    supabase.from('sales_orders').select('id,so_number,grand_total,subtotal,payment_status,customers(name)')
      .eq('customer_id',selected.id).eq('status','confirmed').in('payment_status',['unpaid','partial'])
      .then(({data})=>setInvoices(data||[]))
  },[selected,subType])

  useEffect(()=>{
    if(!selected||subType!=='supplier') return
    supabase.from('purchase_orders').select('id,po_number,status,payment_status,purchase_order_items(quantity,unit_cost)')
      .eq('supplier_id',selected.id).in('status',['submitted','delivered']).in('payment_status',['unpaid','partial'])
      .then(({data})=>setPos((data||[]).map(po=>({...po,total:(po.purchase_order_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.unit_cost||0),0)}))))
  },[selected,subType])

  useEffect(()=>{ if(selInv){setAmount((selInv.grand_total||selInv.subtotal||0).toFixed(2));setDescription(`Customer payment — ${selected?.name} (${selInv.so_number})`) } },[selInv])
  useEffect(()=>{ if(selPO){setAmount((selPO.total||0).toFixed(2));setDescription(`Supplier payment — ${selected?.name} (${selPO.po_number})`) } },[selPO])

  const filtCus = customers.filter(c=>!cusSearch||c.name.toLowerCase().includes(cusSearch.toLowerCase())||(c.phone||'').includes(cusSearch))
  const filtSup = suppliers.filter(s=>!supSearch||s.name.toLowerCase().includes(supSearch.toLowerCase())||(s.phone||'').includes(supSearch))

  async function handleSubmit(e) {
    e.preventDefault(); setError('')
    const amt=parseFloat(amount); if(!amt||amt<=0){setError('Amount must be > 0.');return}
    if(!description.trim()){setError('Description required.');return}
    setSaving(true)
    const tx={date:payDate,direction,amount:amt,description,
      type:subType==='customer'?'customer_payment':subType==='supplier'?'supplier_payment':'general'}
    if(subType==='customer'&&selInv){tx.reference_type='sales_order';tx.reference_id=selInv.id;tx.reference_label=selInv.so_number;tx.customer_name=selected?.name}
    else if(subType==='customer'&&selected){tx.customer_name=selected.name}
    else if(subType==='supplier'&&selPO){tx.reference_type='purchase_order';tx.reference_id=selPO.id;tx.reference_label=selPO.po_number;tx.supplier_name=selected?.name}
    else if(subType==='supplier'&&selected){tx.supplier_name=selected.name}
    const {error:err}=await onAdd(tx); setSaving(false)
    if(err){setError(err.message);return}
    onClose()
  }

  const isCustomer=subType==='customer', isSupplier=subType==='supplier', isGeneral=subType==='general'
  const list=isCustomer?filtCus:isSupplier?filtSup:[]
  const searchVal=isCustomer?cusSearch:supSearch
  const setSearch=isCustomer?setCusSearch:setSupSearch

  // Step 1: direction
  if(!direction) return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
          <p className="text-sm font-medium text-gray-900">Register payment</p>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={16}/></button>
        </div>
        <div className="p-5 space-y-3">
          <button onClick={()=>{setDirection('in');setSubType('customer')}} className="w-full p-4 border-2 border-green-200 rounded-xl bg-green-50 hover:bg-green-100 transition-colors text-left flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0"><TrendingUp size={18} className="text-green-600"/></div>
            <div><p className="text-sm font-medium text-green-800">↑ Money IN</p><p className="text-[11px] text-green-600">Customer payment — receive money</p></div>
          </button>
          <button onClick={()=>setDirection('out')} className="w-full p-4 border-2 border-red-200 rounded-xl bg-red-50 hover:bg-red-100 transition-colors text-left flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0"><TrendingDown size={18} className="text-red-600"/></div>
            <div><p className="text-sm font-medium text-red-800">↓ Money OUT</p><p className="text-[11px] text-red-600">Supplier payment or general expense</p></div>
          </button>
        </div>
      </div>
    </div>
  )

  // Step 2: OUT sub-type
  if(direction==='out'&&!subType) return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2"><button onClick={()=>setDirection(null)} className="text-gray-400 hover:text-gray-600">←</button><p className="text-sm font-medium text-gray-900">Money OUT — type</p></div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={16}/></button>
        </div>
        <div className="p-5 space-y-3">
          <button onClick={()=>setSubType('supplier')} className="w-full p-4 border-2 border-purple-200 rounded-xl bg-purple-50 hover:bg-purple-100 transition-colors text-left flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0"><Truck size={18} className="text-purple-600"/></div>
            <div><p className="text-sm font-medium text-purple-800">Supplier payment</p><p className="text-[11px] text-purple-600">Pay a supplier for a purchase order</p></div>
          </button>
          <button onClick={()=>setSubType('general')} className="w-full p-4 border-2 border-gray-200 rounded-xl bg-gray-50 hover:bg-gray-100 transition-colors text-left flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0"><FileText size={18} className="text-gray-600"/></div>
            <div><p className="text-sm font-medium text-gray-800">General payment</p><p className="text-[11px] text-gray-500">Rent, salaries, utilities, other expenses</p></div>
          </button>
        </div>
      </div>
    </div>
  )

  // Step 3: party + amount form
  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button onClick={()=>{setSelected(null);setSelInv(null);setSelPO(null);isGeneral?setSubType(null):isCustomer?setDirection(null):setSubType(null)}} className="text-gray-400 hover:text-gray-600">←</button>
            <div className="flex items-center gap-1.5"><InOutBadge direction={direction}/><p className="text-sm font-medium text-gray-900">{isGeneral?'General payment':isCustomer?'Customer payment':'Supplier payment'}</p></div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={16}/></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!isGeneral&&(
            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-1.5">{isCustomer?'Customer':'Supplier'} *{selected&&<span className="ml-2 text-primary font-normal">✓ {selected.name}</span>}</label>
              <div className="relative mb-2"><Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400"/><input value={searchVal} onChange={e=>setSearch(e.target.value)} placeholder="Search by name or phone…" className="w-full h-8 pl-7 pr-3 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:border-primary"/></div>
              <div className="border border-gray-200 rounded-lg overflow-hidden max-h-40 overflow-y-auto">
                {list.length===0?<p className="px-3 py-4 text-xs text-gray-400 text-center">No results</p>:list.map(item=>(
                  <button key={item.id} type="button" onClick={()=>{setSelected(item);setSelInv(null);setSelPO(null)}}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs border-b border-gray-100 hover:bg-gray-50 ${selected?.id===item.id?'bg-primary/5 border-l-2 border-l-primary':''}`}>
                    <span className="font-medium text-gray-900">{item.name}</span>
                    {item.phone&&<span className="text-gray-400 text-[10px]">{item.phone}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isCustomer&&selected&&(
            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-1.5">Invoice <span className="text-gray-400 font-normal">(optional)</span></label>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <button type="button" onClick={()=>{setSelInv(null);setAmount('');setDescription('')}} className={`w-full flex items-center px-3 py-2 text-xs border-b border-gray-100 hover:bg-gray-50 ${!selInv?'bg-primary/5 font-medium text-primary':''}`}>No specific invoice</button>
                {invoices.map(inv=>(
                  <button key={inv.id} type="button" onClick={()=>setSelInv(inv)} className={`w-full flex items-center justify-between px-3 py-2 text-xs border-b border-gray-100 hover:bg-gray-50 ${selInv?.id===inv.id?'bg-primary/5 border-l-2 border-l-primary':''}`}>
                    <span className="font-medium text-gray-900">{inv.so_number}</span>
                    <span className="text-gray-500">EGP {(inv.grand_total||inv.subtotal||0).toLocaleString()}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {isSupplier&&selected&&(
            <div>
              <label className="block text-[11px] font-medium text-gray-600 mb-1.5">Purchase Order <span className="text-gray-400 font-normal">(optional)</span></label>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <button type="button" onClick={()=>{setSelPO(null);setAmount('');setDescription('')}} className={`w-full flex items-center px-3 py-2 text-xs border-b border-gray-100 hover:bg-gray-50 ${!selPO?'bg-primary/5 font-medium text-primary':''}`}>No specific PO</button>
                {pos.map(po=>(
                  <button key={po.id} type="button" onClick={()=>setSelPO(po)} className={`w-full flex items-center justify-between px-3 py-2 text-xs border-b border-gray-100 hover:bg-gray-50 ${selPO?.id===po.id?'bg-primary/5 border-l-2 border-l-primary':''}`}>
                    <span className="font-medium text-gray-900">{po.po_number}</span>
                    <span className="text-gray-500">EGP {po.total.toLocaleString()}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-[11px] text-gray-500 mb-1">Amount (EGP) *</label><input type="number" min="0.01" step="0.01" required value={amount} onChange={e=>setAmount(e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/></div>
              <div><label className="block text-[11px] text-gray-500 mb-1">Date</label><input type="date" value={payDate} onChange={e=>setPayDate(e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/></div>
            </div>
            <div><label className="block text-[11px] text-gray-500 mb-1">Description *</label><input value={description} onChange={e=>setDescription(e.target.value)} placeholder={isGeneral?'e.g. Rent, utilities, salary…':'Auto-filled above'} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary" required/></div>
            {error&&<p className="text-[11px] text-red-500">{error}</p>}
            <Button type="submit" variant="primary" size="md" disabled={saving} className="w-full">{saving?'Saving…':'Register payment'}</Button>
          </form>
        </div>
      </div>
    </div>
  )
}

// ── Edit modal ────────────────────────────────────────────────
function EditModal({ tx, onSave, onClose }) {
  const [form,setForm]=useState({date:tx.transaction_date||'',amount:tx.amount||'',description:tx.description||'',direction:tx.direction||'in',party_name:tx.customer_name||tx.supplier_name||''})
  const [saving,setSaving]=useState(false)
  const setF=(k,v)=>setForm(f=>({...f,[k]:v}))
  async function handleSave(e){e.preventDefault();setSaving(true);await onSave(tx.id,form);setSaving(false)}
  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between"><p className="text-sm font-medium text-gray-900">Edit transaction</p><button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={15}/></button></div>
        <form onSubmit={handleSave} className="p-4 space-y-3">
          <div><label className="block text-[11px] text-gray-500 mb-1">Date</label><input type="date" value={form.date} onChange={e=>setF('date',e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/></div>
          <div><label className="block text-[11px] text-gray-500 mb-1">Amount (EGP)</label><input type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setF('amount',e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/></div>
          <div><label className="block text-[11px] text-gray-500 mb-1">Description</label><input value={form.description} onChange={e=>setF('description',e.target.value)} className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/></div>
          {tx.type==='general'&&<div><label className="block text-[11px] text-gray-500 mb-1">Direction</label><div className="flex gap-2">{['in','out'].map(d=><button key={d} type="button" onClick={()=>setF('direction',d)} className={`flex-1 h-8 rounded-lg text-xs border font-medium ${form.direction===d?d==='in'?'bg-green-500 text-white border-green-500':'bg-red-500 text-white border-red-500':'bg-white text-gray-500 border-gray-200'}`}>{d==='in'?'↑ IN':'↓ OUT'}</button>)}</div></div>}
          <div className="flex gap-2"><Button type="submit" variant="primary" size="md" disabled={saving} className="flex-1">{saving?'Saving…':'Save'}</Button><Button type="button" variant="default" size="md" onClick={onClose}>Cancel</Button></div>
        </form>
      </div>
    </div>
  )
}

// ── Delete confirm ────────────────────────────────────────────
function DeleteModal({ tx, onConfirm, onClose }) {
  return(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs mx-4 p-5">
        <div className="flex items-center gap-3 mb-3"><div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0"><Trash2 size={15} className="text-red-600"/></div><div><p className="text-sm font-medium text-gray-900">Delete transaction?</p><p className="text-[11px] text-gray-500">Balances will be recalculated.</p></div></div>
        <p className="text-xs text-gray-600 bg-gray-50 rounded-lg px-3 py-2 mb-4">{tx.description||'Transaction'} — {fmt(tx.amount)}</p>
        <div className="flex gap-2"><Button variant="danger" size="md" className="flex-1" onClick={onConfirm}>Delete</Button><Button variant="default" size="md" className="flex-1" onClick={onClose}>Cancel</Button></div>
      </div>
    </div>
  )
}

function exportCSV(ledger) {
  const h=['Date','Description','Party','Direction','Amount (EGP)','Ref','Balance (EGP)'].join(',')
  const rows=ledger.map(tx=>[fmtDate(tx.transaction_date),`"${tx.description||''}"`,`"${tx.customer_name||tx.supplier_name||''}"`,tx.direction.toUpperCase(),tx.amount,`"${tx.reference_label||''}"`,tx.running_balance].join(','))
  const blob=new Blob([[h,...rows].join('\n')],{type:'text/csv'})
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a');a.href=url;a.download=`cash_ledger_${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(url)
}

// ── Main ──────────────────────────────────────────────────────
export default function Cash() {
  const {transactions,ledger,settings,loading,currentBalance,totalIn,totalOut,saveSettings,addTransaction,editTransaction,deleteTransaction}=useCash()
  const [showSettings,setShowSettings]=useState(false)
  const [showRegister,setShowRegister]=useState(false)
  const [editTx,      setEditTx]      =useState(null)
  const [deleteTx,    setDeleteTx]    =useState(null)
  const [viewInvoice, setViewInvoice] =useState(null)   // so_id
  const [viewPO,      setViewPO]      =useState(null)   // po_id
  const [toast,       setToast]       =useState(null)
  const [search,      setSearch]      =useState('')
  const [dirFilter,   setDirFilter]   =useState('all')
  const [dateFrom,    setDateFrom]    =useState('')
  const [dateTo,      setDateTo]      =useState('')

  function showToast(msg,type='success'){setToast({msg,type});setTimeout(()=>setToast(null),3000)}
  async function handleAdd(tx){const{error}=await addTransaction(tx);if(!error){setShowRegister(false);showToast('Payment registered')}return{error}}
  async function handleEdit(id,updates){const{error}=await editTransaction(id,updates);if(!error){setEditTx(null);showToast('Updated')}}
  async function handleDelete(){const{error}=await deleteTransaction(deleteTx.id);if(!error){setDeleteTx(null);showToast('Deleted')}}

  function handleRefClick(tx) {
    if (tx.reference_type==='sales_order')     setViewInvoice(tx.reference_id)
    else if (tx.reference_type==='purchase_order') setViewPO(tx.reference_id)
  }

  const filteredLedger=useMemo(()=>ledger.filter(tx=>{
    const matchDir=dirFilter==='all'||tx.direction===dirFilter
    const matchSrc=!search||(tx.description||'').toLowerCase().includes(search.toLowerCase())||(tx.customer_name||'').toLowerCase().includes(search.toLowerCase())||(tx.supplier_name||'').toLowerCase().includes(search.toLowerCase())||(tx.reference_label||'').toLowerCase().includes(search.toLowerCase())
    const matchFrom=!dateFrom||tx.transaction_date>=dateFrom
    const matchTo=!dateTo||tx.transaction_date<=dateTo
    return matchDir&&matchSrc&&matchFrom&&matchTo
  }),[ledger,dirFilter,search,dateFrom,dateTo])

  if(loading) return <div className="text-xs text-gray-400 py-12 text-center">Loading cash ledger…</div>

  return(
    <div className="space-y-4">
      {toast&&<div className={`fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg ${toast.type==='error'?'bg-red-600 text-white':'bg-green-600 text-white'}`}>{toast.msg}</div>}

      {showSettings&&<SettingsModal settings={settings} onSave={saveSettings} onClose={()=>setShowSettings(false)}/>}
      {showRegister&&<RegisterPaymentModal onAdd={handleAdd} onClose={()=>setShowRegister(false)}/>}
      {editTx&&<EditModal tx={editTx} onSave={handleEdit} onClose={()=>setEditTx(null)}/>}
      {deleteTx&&<DeleteModal tx={deleteTx} onConfirm={handleDelete} onClose={()=>setDeleteTx(null)}/>}
      {/* Ref link modals */}
      {viewInvoice&&<ViewInvoiceModal soId={viewInvoice} onClose={()=>setViewInvoice(null)}/>}
      {viewPO&&<ViewPOModal poId={viewPO} onClose={()=>setViewPO(null)}/>}

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className={`rounded-xl p-4 border col-span-2 md:col-span-1 ${currentBalance>=0?'bg-green-50 border-green-200':'bg-red-50 border-red-200'}`}>
          <div className="flex items-center gap-2 mb-2"><DollarSign size={14} className={currentBalance>=0?'text-green-600':'text-red-600'}/><p className="text-[11px] font-medium text-gray-600">Current balance</p></div>
          <p className={`text-2xl font-bold ${currentBalance>=0?'text-green-700':'text-red-700'}`}>{fmt(currentBalance)}</p>
          <p className="text-[10px] text-gray-400 mt-1">Opening: {fmt(settings.opening_balance)}</p>
        </div>
        <div className="bg-white rounded-xl p-4 border border-gray-200"><div className="flex items-center gap-2 mb-2"><TrendingUp size={14} className="text-green-500"/><p className="text-[11px] font-medium text-gray-600">Total IN</p></div><p className="text-lg font-bold text-green-600">{fmt(totalIn)}</p><p className="text-[10px] text-gray-400 mt-1">{transactions.filter(t=>t.direction==='in'&&t.type!=='opening').length} receipts</p></div>
        <div className="bg-white rounded-xl p-4 border border-gray-200"><div className="flex items-center gap-2 mb-2"><TrendingDown size={14} className="text-red-500"/><p className="text-[11px] font-medium text-gray-600">Total OUT</p></div><p className="text-lg font-bold text-red-600">{fmt(totalOut)}</p><p className="text-[10px] text-gray-400 mt-1">{transactions.filter(t=>t.direction==='out').length} payments</p></div>
        <div className="bg-white rounded-xl p-4 border border-gray-200"><p className="text-[11px] font-medium text-gray-600 mb-2">Net (IN − OUT)</p><p className={`text-lg font-bold ${totalIn-totalOut>=0?'text-green-600':'text-red-600'}`}>{fmt(totalIn-totalOut)}</p><p className="text-[10px] text-gray-400 mt-1">{transactions.filter(t=>t.type!=='opening').length} total</p></div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative"><Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search description, party, ref…" className="h-8 pl-7 pr-3 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:border-primary w-52"/></div>
        <div className="flex gap-1">{[{k:'all',l:'All'},{k:'in',l:'↑ IN'},{k:'out',l:'↓ OUT'}].map(({k,l})=><button key={k} onClick={()=>setDirFilter(k)} className={`h-8 px-3 rounded-lg text-xs border transition-colors ${dirFilter===k?k==='in'?'bg-green-500 text-white border-green-500':k==='out'?'bg-red-500 text-white border-red-500':'bg-primary text-white border-primary':'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>{l}</button>)}</div>
        <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} className="h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none"/>
        <span className="text-gray-400 text-xs">to</span>
        <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)} className="h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none"/>
        {(dateFrom||dateTo)&&<button onClick={()=>{setDateFrom('');setDateTo('')}} className="text-[10px] text-gray-500 hover:text-gray-700 underline">clear</button>}
        <div className="ml-auto flex gap-2">
          <button onClick={()=>exportCSV(filteredLedger)} className="h-8 px-3 text-xs border border-gray-200 rounded-lg bg-white text-gray-600 hover:bg-gray-50 flex items-center gap-1.5"><Download size={12}/> CSV</button>
          <button onClick={()=>setShowSettings(true)} className="h-8 px-3 text-xs border border-gray-200 rounded-lg bg-white text-gray-600 hover:bg-gray-50 flex items-center gap-1.5"><Settings size={12}/> Settings</button>
          <Button variant="primary" size="md" onClick={()=>setShowRegister(true)}><Plus size={12}/> Register payment</Button>
        </div>
      </div>

      {/* Ledger table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-3 py-2.5 text-[10px] font-medium text-gray-500">Date</th>
                <th className="text-left px-3 py-2.5 text-[10px] font-medium text-gray-500">Description</th>
                <th className="text-left px-3 py-2.5 text-[10px] font-medium text-gray-500 hidden md:table-cell">Party</th>
                <th className="text-left px-3 py-2.5 text-[10px] font-medium text-gray-500">Type</th>
                <th className="text-right px-3 py-2.5 text-[10px] font-medium text-gray-500">IN (EGP)</th>
                <th className="text-right px-3 py-2.5 text-[10px] font-medium text-gray-500">OUT (EGP)</th>
                {/* Ref column — clickable eye icon */}
                <th className="text-left px-3 py-2.5 text-[10px] font-medium text-gray-500 hidden md:table-cell">Ref</th>
                <th className="text-right px-3 py-2.5 text-[10px] font-medium text-gray-500">Balance</th>
                <th className="w-16 px-3"></th>
              </tr>
            </thead>
            <tbody>
              {filteredLedger.length===0?(
                <tr><td colSpan={9} className="px-3 py-10 text-center text-xs text-gray-400">
                  {transactions.length===0?'No transactions yet. Set your opening balance in Settings, then register a payment.':'No transactions match the current filter.'}
                </td></tr>
              ):filteredLedger.map(tx=>{
                const isOpening=tx.type==='opening'
                const isIn=tx.direction==='in'
                const hasRef=!!(tx.reference_id&&tx.reference_label&&tx.reference_type)
                return(
                  <tr key={tx.id} className={`border-b border-gray-100 hover:bg-gray-50 transition-colors ${isOpening?'bg-blue-50/40':''}${isIn&&!isOpening?' bg-green-50/15':''}${!isIn?' bg-red-50/10':''}`}>
                    <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">{fmtDate(tx.transaction_date)}</td>
                    <td className="px-3 py-2.5"><p className={`font-medium ${isOpening?'text-blue-700 italic':'text-gray-900'}`}>{tx.description||'—'}</p></td>
                    <td className="px-3 py-2.5 hidden md:table-cell text-gray-500">{tx.customer_name||tx.supplier_name||'—'}</td>
                    <td className="px-3 py-2.5">{isOpening?<span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700">Opening</span>:<InOutBadge direction={tx.direction}/>}</td>
                    <td className={`px-3 py-2.5 text-right font-medium ${isIn?'text-green-600':'text-gray-300'}`}>{isIn?parseFloat(tx.amount).toLocaleString():'—'}</td>
                    <td className={`px-3 py-2.5 text-right font-medium ${!isIn?'text-red-600':'text-gray-300'}`}>{!isIn?parseFloat(tx.amount).toLocaleString():'—'}</td>
                    {/* Ref column — Eye icon opens view modal */}
                    <td className="px-3 py-2.5 hidden md:table-cell">
                      {hasRef ? (
                        <button
                          onClick={() => handleRefClick(tx)}
                          className="flex items-center gap-1.5 group text-[10px] font-medium text-blue-600
                                     hover:text-blue-800 transition-colors">
                          <Eye size={11} className="opacity-60 group-hover:opacity-100 flex-shrink-0"/>
                          <span className="font-mono">{tx.reference_label}</span>
                          <span className="text-[9px] text-blue-400 group-hover:text-blue-600">
                            {tx.reference_type==='sales_order'?'Invoice':'PO'}
                          </span>
                        </button>
                      ):(
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-bold ${tx.running_balance>=0?'text-gray-900':'text-red-600'}`}>{tx.running_balance.toLocaleString()}</td>
                    <td className="px-3 py-2.5">
                      {isOpening?<span className="text-[9px] text-gray-400">Protected</span>:(
                        <div className="flex gap-1">
                          <button onClick={()=>setEditTx(tx)} className="h-6 w-6 flex items-center justify-center rounded border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100" title="Edit"><Edit2 size={10}/></button>
                          <button onClick={()=>setDeleteTx(tx)} className="h-6 w-6 flex items-center justify-center rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100" title="Delete"><Trash2 size={10}/></button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 flex items-center justify-between">
          <p className="text-[10px] text-gray-400">{filteredLedger.length} of {ledger.length} transactions</p>
          {filteredLedger.length>0&&<p className="text-[10px] text-gray-500">Balance: <span className={`font-medium ${filteredLedger[filteredLedger.length-1].running_balance>=0?'text-green-600':'text-red-600'}`}>{fmt(filteredLedger[filteredLedger.length-1].running_balance)}</span></p>}
        </div>
      </Card>
    </div>
  )
}
