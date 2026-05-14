import { useState } from 'react'
import {
  Plus, Edit2, Trash2, ToggleLeft, ToggleRight,
  FileText, X, BookOpen
} from 'lucide-react'
import { useCustomers }   from '../hooks/useCustomers'
import { useSalesOrders, calcDiscount } from '../hooks/useSalesOrders'
import { supabase }       from '../lib/supabase'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import StatusPill from '../components/ui/StatusPill'
import CustomerForm from '../components/forms/CustomerForm'
import CustomerLedger from '../components/ui/CustomerLedger'

const CM = {
  blue:   'border-blue-200   bg-blue-50   text-blue-700   hover:bg-blue-100',
  red:    'border-red-200    bg-red-50    text-red-700    hover:bg-red-100',
  amber:  'border-amber-200  bg-amber-50  text-amber-700  hover:bg-amber-100',
  green:  'border-green-200  bg-green-50  text-green-700  hover:bg-green-100',
  purple: 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100',
  teal:   'border-teal-200   bg-teal-50   text-teal-700   hover:bg-teal-100',
}
function AB({ icon, label, color, onClick }) {
  return (
    <button onClick={onClick} title={label}
      className={`h-6 px-1.5 text-[10px] border rounded flex items-center gap-1 transition-colors ${CM[color]}`}>
      {icon} {label}
    </button>
  )
}

const EMPTY_ITEM = { product_id: '', quantity: 1, unit_price: '', cost_price: '' }

function InvoiceForm({ customer, onClose, onCreated }) {
  const { createOrder, confirmOrder } = useSalesOrders()
  const [products,  setProducts]  = useState([])
  const [items,     setItems]     = useState([{ ...EMPTY_ITEM }])
  const [discount,  setDiscount]  = useState({ type: 'none', value: 0 })
  const [notes,     setNotes]     = useState('')
  const [saving,    setSaving]    = useState(false)
  const [error,     setError]     = useState('')
  const [stockWarn, setStockWarn] = useState([])

  useState(() => {
    supabase.from('products')
      .select('id,name_en,name_ar,sku,sale_price,cost_price,quantity')
      .order('name_en')
      .then(({ data }) => setProducts(data || []))
  })

  function setItem(idx, key, val) {
    setItems(prev => {
      const next = [...prev]; next[idx] = { ...next[idx], [key]: val }
      if (key === 'product_id') {
        const p = products.find(p => p.id === val)
        if (p) { next[idx].unit_price = p.sale_price; next[idx].cost_price = p.cost_price }
      }
      return next
    })
  }

  const { subtotal, discountAmount, grandTotal } = calcDiscount(items, discount.type, discount.value)

  async function handleCreate(e, asDraft = false) {
    e.preventDefault(); setError(''); setStockWarn([])
    if (items.some(i => !i.product_id || !i.quantity || !i.unit_price)) {
      setError('All rows need a product, quantity and price.'); return
    }
    setSaving(true)
    const payload = { customer_id: customer.id, status: 'draft', notes, discount_type: discount.type, discount_value: discount.value }
    const { data: so, error: createErr } = await createOrder(payload, items)
    if (createErr) { setError(createErr.message); setSaving(false); return }

    if (!asDraft) {
      const { error: confErr, stockWarnings } = await confirmOrder(so.id)
      if (stockWarnings?.length) { setStockWarn(stockWarnings); setSaving(false); return }
      if (confErr) { setError(confErr.message); setSaving(false); return }
    }

    setSaving(false)
    onCreated(so, asDraft)
  }

  return (
    <div className="bg-teal-50 border-l-4 border-teal-400 rounded-r-xl px-4 py-3 mx-2 mb-2">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-xs font-medium text-teal-800">New invoice for {customer.name}</p>
          <p className="text-[10px] text-teal-600">Confirming will deduct quantities from inventory</p>
        </div>
        <button onClick={onClose} className="text-teal-400 hover:text-teal-600"><X size={14} /></button>
      </div>

      <form onSubmit={handleCreate} className="space-y-3">
        {stockWarn.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-[11px] font-medium text-red-700 mb-1">Insufficient stock:</p>
            {stockWarn.map((w, i) => <p key={i} className="text-[11px] text-red-600">{w.name}: need {w.required}, have {w.available}</p>)}
          </div>
        )}

        <div className="border border-teal-200 rounded-lg overflow-hidden bg-white">
          <table className="w-full text-xs">
            <thead className="bg-teal-50">
              <tr>
                <th className="text-left px-2 py-1.5 text-[10px] font-medium text-teal-700">Product</th>
                <th className="text-left px-2 py-1.5 text-[10px] font-medium text-teal-700 w-16">Qty</th>
                <th className="text-left px-2 py-1.5 text-[10px] font-medium text-teal-700 w-28">Price (EGP)</th>
                <th className="text-left px-2 py-1.5 text-[10px] font-medium text-teal-700 w-24">Subtotal</th>
                <th className="w-7"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => {
                const sub  = (parseFloat(item.unit_price)||0)*(parseInt(item.quantity)||0)
                const prod = products.find(p=>p.id===item.product_id)
                const over = prod&&parseInt(item.quantity)>prod.quantity
                return (
                  <tr key={idx} className={`border-t border-gray-100 ${over?'bg-red-50/40':''}`}>
                    <td className="px-2 py-1"><select value={item.product_id} onChange={e=>setItem(idx,'product_id',e.target.value)} className="w-full h-6 border border-gray-200 rounded px-1.5 text-xs bg-white focus:outline-none"><option value="">— Select —</option>{products.map(p=><option key={p.id} value={p.id}>{p.name_en} (stock: {p.quantity})</option>)}</select></td>
                    <td className="px-2 py-1"><input type="number" min="1" value={item.quantity} onChange={e=>setItem(idx,'quantity',e.target.value)} className={`w-full h-6 border rounded px-1.5 text-xs text-center focus:outline-none ${over?'border-red-300 bg-red-50':'border-gray-200'}`}/></td>
                    <td className="px-2 py-1"><input type="number" min="0" step="0.01" value={item.unit_price} onChange={e=>setItem(idx,'unit_price',e.target.value)} className="w-full h-6 border border-gray-200 rounded px-1.5 text-xs focus:outline-none"/></td>
                    <td className="px-2 py-1 font-medium text-gray-800 text-[11px]">EGP {sub.toLocaleString()}</td>
                    <td className="px-1 py-1">{items.length>1&&<button type="button" onClick={()=>setItems(p=>p.filter((_,i)=>i!==idx))} className="text-red-400 hover:text-red-600"><X size={11}/></button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center gap-3">
          <button type="button" onClick={()=>setItems(p=>[...p,{...EMPTY_ITEM}])} className="text-[10px] text-teal-600 hover:text-teal-800 font-medium">+ Add line</button>
          <div className="flex items-center gap-1 ml-auto">
            <span className="text-[10px] text-teal-700">Discount:</span>
            {['none','percent','fixed'].map(t=><button key={t} type="button" onClick={()=>setDiscount(d=>({...d,type:t}))} className={`h-5 px-1.5 rounded text-[10px] border transition-colors ${discount.type===t?'bg-teal-600 text-white border-teal-600':'bg-white text-gray-500 border-gray-200'}`}>{t==='none'?'—':t==='percent'?'%':'EGP'}</button>)}
            {discount.type!=='none'&&<input type="number" min="0" step="0.01" value={discount.value} onChange={e=>setDiscount(d=>({...d,value:e.target.value}))} className="w-16 h-5 border border-teal-200 rounded px-1.5 text-[10px] focus:outline-none"/>}
          </div>
        </div>

        <div className="flex items-center gap-4 text-[11px] px-2 py-1.5 bg-white/60 rounded-lg">
          <span className="text-gray-600">Subtotal: <strong>EGP {subtotal.toLocaleString()}</strong></span>
          {discountAmount>0&&<span className="text-amber-600">Discount: <strong>− EGP {discountAmount.toLocaleString()}</strong></span>}
          <span className="ml-auto text-green-700 font-medium text-xs">Total: EGP {grandTotal.toLocaleString()}</span>
        </div>

        <input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Notes (optional)" className="w-full h-7 border border-teal-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none"/>
        {error&&<p className="text-[11px] text-red-500">{error}</p>}
        <div className="flex gap-2">
          <Button type="button" variant="default" size="sm" disabled={saving} onClick={e=>handleCreate(e,true)}>Save as draft</Button>
          <Button type="submit" variant="primary" size="sm" disabled={saving} className="flex-1">{saving?'Creating…':'Confirm & deduct stock'}</Button>
        </div>
      </form>
    </div>
  )
}

export default function Customers() {
  const { customers, loading, addCustomer, updateCustomer, deleteCustomer, toggleActive } = useCustomers()
  const [search,        setSearch]        = useState('')
  const [filter,        setFilter]        = useState('all')
  const [showForm,      setShowForm]      = useState(false)
  const [editItem,      setEditItem]      = useState(null)
  const [ledgerFor,     setLedgerFor]     = useState(null)
  const [invoiceFor,    setInvoiceFor]    = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [toast,         setToast]         = useState(null)

  function showToast(msg) { setToast(msg); setTimeout(()=>setToast(null),3500) }

  function handleInvoiceCreated(so, asDraft) {
    setInvoiceFor(null)
    showToast(asDraft?`Draft ${so.so_number} saved — go to Invoices to confirm`:`Invoice ${so.so_number} confirmed — stock deducted`)
  }

  const filtered = customers.filter(c => {
    const ms=!search||c.name.toLowerCase().includes(search.toLowerCase())||(c.email||'').toLowerCase().includes(search.toLowerCase())||(c.phone||'').toLowerCase().includes(search.toLowerCase())
    const mf=filter==='all'?true:filter==='active'?c.is_active!==false:c.is_active===false
    return ms&&mf
  })

  if (loading) return <div className="text-xs text-gray-400 py-8 text-center">Loading customers…</div>

  // ── Ledger view — now passes customerName for CSV export ──
  if (ledgerFor) return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="md" onClick={() => setLedgerFor(null)}>← Back</Button>
          <h2 className="text-sm font-medium text-gray-900">{ledgerFor.name} — Ledger</h2>
        </div>
        <Button variant="primary" size="md" onClick={()=>{ setLedgerFor(null); setInvoiceFor(ledgerFor) }}>
          New invoice
        </Button>
      </div>
      {/* Pass customerName so ledger CSV filename includes it */}
      <CustomerLedger customerId={ledgerFor.id} customerName={ledgerFor.name} />
    </div>
  )

  return (
    <div className="space-y-4">

      {toast&&<div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg bg-green-600 text-white">{toast}</div>}

      {(showForm||editItem)&&(
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-100"><h3 className="text-xs font-medium">{editItem?'Edit customer':'Add new customer'}</h3></div>
          <div className="p-4">
            <CustomerForm initial={editItem||{}} onSuccess={()=>{setShowForm(false);setEditItem(null)}} onCancel={()=>{setShowForm(false);setEditItem(null)}} onSave={editItem?data=>updateCustomer(editItem.id,data):data=>addCustomer(data)}/>
          </div>
        </div>
      )}

      {confirmDelete&&(
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center justify-between gap-3">
          <p className="text-xs text-red-700">Delete <strong>{confirmDelete.name}</strong>?</p>
          <div className="flex gap-2 flex-shrink-0">
            <Button variant="danger" size="sm" onClick={async()=>{await deleteCustomer(confirmDelete.id);setConfirmDelete(null)}}>Delete</Button>
            <Button variant="default" size="sm" onClick={()=>setConfirmDelete(null)}>Cancel</Button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, email or phone…" className="h-8 border border-gray-200 rounded-lg px-3 text-xs bg-white focus:outline-none focus:border-primary flex-1 max-w-72"/>
        <div className="flex gap-1">
          {[{key:'all',label:`All (${customers.length})`},{key:'active',label:`Active (${customers.filter(c=>c.is_active!==false).length})`},{key:'inactive',label:`Inactive (${customers.filter(c=>c.is_active===false).length})`}].map(({key,label})=>(
            <button key={key} onClick={()=>setFilter(key)} className={`h-7 px-2.5 rounded-lg text-xs border transition-colors ${filter===key?'bg-primary text-white border-primary':'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>{label}</button>
          ))}
        </div>
        {!showForm&&!editItem&&<Button variant="primary" size="md" onClick={()=>setShowForm(true)} className="ml-auto"><Plus size={12}/> Add customer</Button>}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Name</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Email</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Phone</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-20">Status</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length===0?(<tr><td colSpan={5} className="px-3 py-8 text-center text-xs text-gray-400">No customers found</td></tr>):
              filtered.map(c=>(
                <>
                  <tr key={c.id} className={`border-b border-gray-100 hover:bg-gray-50 transition-colors ${c.is_active===false?'opacity-60':''} ${invoiceFor?.id===c.id?'bg-teal-50/30':''}`}>
                    <td className="px-3 py-2.5"><div className="flex items-center gap-2"><div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-[9px] font-medium text-blue-700 flex-shrink-0">{c.name.slice(0,2).toUpperCase()}</div><span className="font-medium text-gray-900 truncate max-w-[110px]">{c.name}</span></div></td>
                    <td className="px-3 py-2.5 hidden sm:table-cell text-gray-500 truncate max-w-[150px]">{c.email||'—'}</td>
                    <td className="px-3 py-2.5 text-gray-700 font-medium whitespace-nowrap">{c.phone||'—'}</td>
                    <td className="px-3 py-2.5"><StatusPill status={c.is_active!==false?'active':'inactive'}/></td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        <AB icon={<Edit2 size={9}/>} label="Edit" color="blue" onClick={()=>setEditItem(c)}/>
                        <AB icon={<Trash2 size={9}/>} label="Delete" color="red" onClick={()=>setConfirmDelete(c)}/>
                        <AB icon={c.is_active!==false?<ToggleRight size={9}/>:<ToggleLeft size={9}/>} label={c.is_active!==false?'Deactivate':'Activate'} color={c.is_active!==false?'amber':'green'} onClick={()=>toggleActive(c.id,c.is_active!==false)}/>
                        <AB icon={<BookOpen size={9}/>} label="Ledger" color="purple" onClick={()=>setLedgerFor(c)}/>
                        <AB icon={<FileText size={9}/>} label={invoiceFor?.id===c.id?'Close':'Invoice'} color="teal" onClick={()=>setInvoiceFor(invoiceFor?.id===c.id?null:c)}/>
                      </div>
                    </td>
                  </tr>
                  {invoiceFor?.id===c.id&&(
                    <tr key={`inv-${c.id}`}><td colSpan={5} className="p-0">
                      <InvoiceForm customer={c} onClose={()=>setInvoiceFor(null)} onCreated={handleInvoiceCreated}/>
                    </td></tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">{filtered.length} of {customers.length} customers</div>
      </div>
    </div>
  )
}
