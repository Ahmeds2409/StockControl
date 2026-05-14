import { useState } from 'react'
import {
  Plus, Edit2, Trash2, ToggleLeft, ToggleRight,
  BookOpen, PackagePlus, X, Truck, List
} from 'lucide-react'
import { useSuppliers }      from '../hooks/useSuppliers'
import { usePurchaseOrders } from '../hooks/usePurchaseOrders'
import { supabase }          from '../lib/supabase'
import Card, { CardHeader, CardTitle, CardBody } from '../components/ui/Card'
import Button from '../components/ui/Button'
import StatusPill from '../components/ui/StatusPill'
import SupplierForm from '../components/forms/SupplierForm'
import SupplierLedger from '../components/ui/SupplierLedger'

const CM = {
  blue:   'border-blue-200   bg-blue-50   text-blue-700   hover:bg-blue-100',
  red:    'border-red-200    bg-red-50    text-red-700    hover:bg-red-100',
  amber:  'border-amber-200  bg-amber-50  text-amber-700  hover:bg-amber-100',
  green:  'border-green-200  bg-green-50  text-green-700  hover:bg-green-100',
  purple: 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100',
  teal:   'border-teal-200   bg-teal-50   text-teal-700   hover:bg-teal-100',
  gray:   'border-gray-200   bg-gray-50   text-gray-600   hover:bg-gray-100',
}
function AB({ icon, label, color, onClick }) {
  return (
    <button onClick={onClick} title={label}
      className={`h-6 px-1.5 text-[10px] border rounded flex items-center gap-1 transition-colors ${CM[color]}`}>
      {icon} {label}
    </button>
  )
}

const EMPTY_ITEM = { product_id: '', quantity: 1, unit_cost: '' }

function GRNForm({ supplier, onClose, onCreated }) {
  const { createOrder, markDelivered } = usePurchaseOrders()
  const [products,   setProducts]   = useState([])
  const [items,      setItems]      = useState([{ ...EMPTY_ITEM }])
  const [invoiceRef, setInvoiceRef] = useState('')
  const [expDel,     setExpDel]     = useState('')
  const [notes,      setNotes]      = useState('')
  const [saving,     setSaving]     = useState(false)
  const [error,      setError]      = useState('')

  useState(() => {
    supabase.from('products').select('id,name_en,name_ar,sku,cost_price,quantity')
      .order('name_en').then(({ data }) => setProducts(data || []))
  })

  function setItem(idx, key, val) {
    setItems(prev => {
      const next = [...prev]; next[idx] = { ...next[idx], [key]: val }
      if (key === 'product_id') {
        const p = products.find(p => p.id === val)
        if (p) next[idx].unit_cost = p.cost_price
      }
      return next
    })
  }

  const total = items.reduce((s, i) =>
    s + (parseFloat(i.unit_cost) || 0) * (parseInt(i.quantity) || 0), 0)

  async function handleSubmit(e, directDeliver = false) {
    e.preventDefault(); setError('')
    const valid = items.filter(i => i.product_id && i.quantity && i.unit_cost)
    if (!valid.length) { setError('Add at least one product with quantity and cost.'); return }
    setSaving(true)
    const { data: po, error: createErr } = await createOrder({
      supplier_id: supplier.id, invoice_ref: invoiceRef,
      expected_delivery: expDel, notes,
      status: directDeliver ? 'submitted' : 'draft',
    }, valid)
    if (createErr) { setError(createErr.message); setSaving(false); return }
    if (directDeliver) await markDelivered(po.id)
    setSaving(false)
    onCreated(po, directDeliver)
  }

  return (
    <div className="bg-teal-50 border-l-4 border-teal-400 rounded-r-xl px-4 py-3 mx-2 mb-2">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-xs font-medium text-teal-800 flex items-center gap-1.5">
            <PackagePlus size={13} /> GRN / Purchase Order — {supplier.name}
          </p>
          <p className="text-[10px] text-teal-600 mt-0.5">"Receive now" will immediately increase inventory</p>
        </div>
        <button onClick={onClose} className="text-teal-400 hover:text-teal-600"><X size={14} /></button>
      </div>
      <form onSubmit={e => handleSubmit(e, false)} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-teal-700 mb-0.5">Supplier invoice # (ref.)</label>
            <input value={invoiceRef} onChange={e => setInvoiceRef(e.target.value)}
              className="w-full h-7 border border-teal-200 rounded-lg px-2 text-xs bg-white focus:outline-none" />
          </div>
          <div>
            <label className="block text-[10px] text-teal-700 mb-0.5">Expected delivery</label>
            <input type="date" value={expDel} onChange={e => setExpDel(e.target.value)}
              className="w-full h-7 border border-teal-200 rounded-lg px-2 text-xs bg-white focus:outline-none" />
          </div>
        </div>
        <div className="border border-teal-200 rounded-lg overflow-hidden bg-white">
          <table className="w-full text-xs">
            <thead className="bg-teal-50">
              <tr>
                <th className="text-left px-2 py-1.5 text-[10px] font-medium text-teal-700">Product</th>
                <th className="text-left px-2 py-1.5 text-[10px] font-medium text-teal-700 w-16">Qty</th>
                <th className="text-left px-2 py-1.5 text-[10px] font-medium text-teal-700 w-28">Unit cost</th>
                <th className="text-left px-2 py-1.5 text-[10px] font-medium text-teal-700 w-24">Subtotal</th>
                <th className="w-7"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => {
                const sub = (parseFloat(item.unit_cost) || 0) * (parseInt(item.quantity) || 0)
                return (
                  <tr key={idx} className="border-t border-gray-100">
                    <td className="px-2 py-1">
                      <select value={item.product_id} onChange={e => setItem(idx, 'product_id', e.target.value)}
                        className="w-full h-6 border border-gray-200 rounded px-1.5 text-xs bg-white focus:outline-none">
                        <option value="">— Select —</option>
                        {products.map(p => <option key={p.id} value={p.id}>{p.name_en} (current: {p.quantity})</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-1">
                      <input type="number" min="1" value={item.quantity} onChange={e => setItem(idx,'quantity',e.target.value)}
                        className="w-full h-6 border border-gray-200 rounded px-1.5 text-xs text-center focus:outline-none" />
                    </td>
                    <td className="px-2 py-1">
                      <input type="number" min="0" step="0.01" value={item.unit_cost} onChange={e => setItem(idx,'unit_cost',e.target.value)}
                        className="w-full h-6 border border-gray-200 rounded px-1.5 text-xs focus:outline-none" />
                    </td>
                    <td className="px-2 py-1 font-medium text-gray-800 text-[11px]">EGP {sub.toLocaleString()}</td>
                    <td className="px-1 py-1">
                      {items.length > 1 && (
                        <button type="button" onClick={() => setItems(p => p.filter((_, i) => i !== idx))}
                          className="text-red-400 hover:text-red-600"><X size={11} /></button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => setItems(p => [...p, { ...EMPTY_ITEM }])}
            className="text-[10px] text-teal-600 hover:text-teal-800 font-medium">+ Add line</button>
          <span className="text-xs font-medium text-green-700">Total: EGP {total.toLocaleString()}</span>
        </div>
        <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Notes (optional)"
          className="w-full h-7 border border-teal-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none" />
        {error && <p className="text-[11px] text-red-500">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" variant="default" size="sm" disabled={saving}>Save as draft</Button>
          <Button type="button" variant="primary" size="sm" disabled={saving} className="flex-1 flex items-center gap-1.5"
            onClick={e => handleSubmit(e, true)}>
            <Truck size={11} /> {saving ? 'Saving…' : 'Receive now (add to stock)'}
          </Button>
        </div>
      </form>
    </div>
  )
}

const LOG_COLORS = { delivery:'bg-green-50 text-green-700', order:'bg-blue-50 text-blue-700', payment:'bg-teal-50 text-teal-700', return:'bg-red-50 text-red-700', price_update:'bg-amber-50 text-amber-700', note:'bg-gray-100 text-gray-600' }
const LOG_DOTS   = { delivery:'bg-green-500', order:'bg-blue-500', payment:'bg-teal-500', return:'bg-red-500', price_update:'bg-amber-500', note:'bg-gray-400' }

function SupplierDetail({ supplier, fetchLogs, addLog, onClose, onGRN }) {
  const [logs, setLogs] = useState([])
  const [loadingLogs, setLoadingLogs] = useState(true)
  const [showLogForm, setShowLogForm] = useState(false)
  const [logForm, setLogForm] = useState({ log_type:'note', description:'', amount:'' })

  useState(() => {
    fetchLogs(supplier.id).then(({ data }) => { setLogs(data||[]); setLoadingLogs(false) })
  })

  async function submitLog(e) {
    e.preventDefault()
    await addLog({ ...logForm, supplier_id:supplier.id, amount:logForm.amount||null })
    setShowLogForm(false)
    setLogForm({ log_type:'note', description:'', amount:'' })
    const { data } = await fetchLogs(supplier.id)
    setLogs(data||[])
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="md" onClick={onClose}>← Back</Button>
          <h2 className="text-sm font-medium text-gray-900">{supplier.name}</h2>
          <StatusPill status={supplier.is_active !== false ? 'active' : 'inactive'} />
        </div>
        <div className="flex gap-2">
          <Button variant="default" size="md" onClick={() => setShowLogForm(v=>!v)}>
            <Plus size={12} /> Log entry
          </Button>
          <Button variant="primary" size="md" onClick={() => onGRN(supplier)}>
            <PackagePlus size={12} /> Create GRN
          </Button>
        </div>
      </div>
      {showLogForm && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-100"><p className="text-xs font-medium">Add log</p></div>
          <form onSubmit={submitLog} className="p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Log type</label>
                <select value={logForm.log_type} onChange={e=>setLogForm(f=>({...f,log_type:e.target.value}))}
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none">
                  {['note','delivery','order','payment','return','price_update'].map(t=><option key={t} value={t}>{t.replace('_',' ')}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Amount (EGP)</label>
                <input type="number" value={logForm.amount} onChange={e=>setLogForm(f=>({...f,amount:e.target.value}))}
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none"/>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-gray-500 mb-1">Description *</label>
              <input required value={logForm.description} onChange={e=>setLogForm(f=>({...f,description:e.target.value}))}
                className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none"/>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="primary" size="md" className="flex-1">Save</Button>
              <Button type="button" variant="default" size="md" onClick={()=>setShowLogForm(false)}>Cancel</Button>
            </div>
          </form>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs font-medium text-gray-900 mb-3">Contact details</p>
          {[['Contact person',supplier.contact_person],['Email',supplier.email],['Phone',supplier.phone],['Lead time',supplier.lead_time_days?`${supplier.lead_time_days} days`:null]].filter(([,v])=>v).map(([label,val])=>(
            <div key={label} className="mb-2.5"><p className="text-[10px] text-gray-400">{label}</p><p className="text-xs font-medium text-gray-900">{val}</p></div>
          ))}
        </div>
        <div className="md:col-span-2 bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-100"><p className="text-xs font-medium text-gray-900">Activity log</p></div>
          <div className="p-4">
            {loadingLogs?<p className="text-xs text-gray-400">Loading…</p>:logs.length===0?<p className="text-xs text-gray-400 text-center">No activity yet</p>:logs.map((log,i)=>(
              <div key={log.id} className="flex gap-3 pb-4">
                <div className="flex flex-col items-center pt-1">
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${LOG_DOTS[log.log_type]||'bg-gray-300'}`}/>
                  {i<logs.length-1&&<div className="w-px flex-1 bg-gray-200 mt-1"/>}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${LOG_COLORS[log.log_type]}`}>{log.log_type.replace('_',' ')}</span>
                    <span className="text-[10px] text-gray-400">{new Date(log.created_at).toLocaleDateString('en-GB')}</span>
                  </div>
                  <p className="text-xs text-gray-900">{log.description}</p>
                  {log.amount&&<p className="text-[10px] font-medium text-green-600 mt-0.5">EGP {Number(log.amount).toLocaleString()}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Suppliers() {
  const { suppliers, loading, addSupplier, updateSupplier, deleteSupplier, toggleActive, fetchLogs, addLog } = useSuppliers()
  const [search,        setSearch]        = useState('')
  const [filter,        setFilter]        = useState('all')
  const [detailFor,     setDetailFor]     = useState(null)
  const [ledgerFor,     setLedgerFor]     = useState(null)   // Fix 6: ledger view
  const [grnFor,        setGrnFor]        = useState(null)
  const [showForm,      setShowForm]      = useState(false)
  const [editItem,      setEditItem]      = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [toast,         setToast]         = useState(null)

  function showToast(msg) { setToast(msg); setTimeout(()=>setToast(null),3500) }

  function handleGRNCreated(po, directDeliver) {
    setGrnFor(null)
    showToast(directDeliver
      ? `PO ${po.po_number} received — inventory updated`
      : `PO ${po.po_number} saved as draft`)
  }

  const filtered = suppliers.filter(s => {
    const ms = !search || s.name.toLowerCase().includes(search.toLowerCase())
    const mf = filter==='all' ? true : filter==='active' ? s.is_active!==false : s.is_active===false
    return ms && mf
  })

  if (loading) return <div className="text-xs text-gray-400 py-8 text-center">Loading suppliers…</div>

  // Fix 6: Ledger view
  if (ledgerFor) return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="md" onClick={()=>setLedgerFor(null)}>← Back</Button>
          <h2 className="text-sm font-medium text-gray-900">{ledgerFor.name} — Ledger</h2>
        </div>
        <Button variant="primary" size="md" onClick={()=>{ setLedgerFor(null); setGrnFor(ledgerFor) }}>
          <PackagePlus size={12}/> Create GRN
        </Button>
      </div>
      <SupplierLedger supplierId={ledgerFor.id} supplierName={ledgerFor.name}/>
    </div>
  )

  // Detail view
  if (detailFor) return (
    <SupplierDetail supplier={detailFor} fetchLogs={fetchLogs} addLog={addLog}
      onClose={()=>setDetailFor(null)} onGRN={s=>{ setDetailFor(null); setGrnFor(s) }}/>
  )

  return (
    <div className="space-y-4">
      {toast&&<div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg bg-green-600 text-white">{toast}</div>}

      {(showForm||editItem)&&(
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-100"><h3 className="text-xs font-medium">{editItem?'Edit supplier':'Add new supplier'}</h3></div>
          <div className="p-4">
            <SupplierForm initial={editItem||{}}
              onSuccess={()=>{setShowForm(false);setEditItem(null)}}
              onCancel={()=>{setShowForm(false);setEditItem(null)}}
              onSave={editItem?data=>updateSupplier(editItem.id,data):data=>addSupplier(data)}/>
          </div>
        </div>
      )}

      {confirmDelete&&(
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center justify-between gap-3">
          <p className="text-xs text-red-700">Delete <strong>{confirmDelete.name}</strong>?</p>
          <div className="flex gap-2 flex-shrink-0">
            <Button variant="danger" size="sm" onClick={async()=>{await deleteSupplier(confirmDelete.id);setConfirmDelete(null)}}>Delete</Button>
            <Button variant="default" size="sm" onClick={()=>setConfirmDelete(null)}>Cancel</Button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search suppliers…"
          className="h-8 border border-gray-200 rounded-lg px-3 text-xs bg-white focus:outline-none focus:border-primary flex-1 max-w-64"/>
        <div className="flex gap-1">
          {[{key:'all',label:`All (${suppliers.length})`},{key:'active',label:`Active (${suppliers.filter(s=>s.is_active!==false).length})`},{key:'inactive',label:`Inactive (${suppliers.filter(s=>s.is_active===false).length})`}].map(({key,label})=>(
            <button key={key} onClick={()=>setFilter(key)}
              className={`h-7 px-2.5 rounded-lg text-xs border transition-colors ${filter===key?'bg-primary text-white border-primary':'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
              {label}
            </button>
          ))}
        </div>
        {!showForm&&!editItem&&(
          <Button variant="primary" size="md" onClick={()=>setShowForm(true)} className="ml-auto">
            <Plus size={12}/> Add supplier
          </Button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Supplier</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Contact</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Phone</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-20">Status</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length===0?(
                <tr><td colSpan={5} className="px-3 py-8 text-center text-xs text-gray-400">No suppliers found</td></tr>
              ):filtered.map(s=>(
                <>
                  <tr key={s.id} className={`border-b border-gray-100 hover:bg-gray-50 transition-colors ${s.is_active===false?'opacity-60':''} ${grnFor?.id===s.id?'bg-teal-50/30':''}`}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center text-[9px] font-medium text-purple-700 flex-shrink-0">{s.name.slice(0,2).toUpperCase()}</div>
                        <span className="font-medium text-gray-900 truncate">{s.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 hidden sm:table-cell text-gray-500">{s.contact_person||'—'}</td>
                    <td className="px-3 py-2.5 text-gray-700 font-medium whitespace-nowrap">{s.phone||'—'}</td>
                    <td className="px-3 py-2.5"><StatusPill status={s.is_active!==false?'active':'inactive'}/></td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        <AB icon={<BookOpen size={9}/>} label="View" color="purple" onClick={()=>setDetailFor(s)}/>
                        {/* Fix 6: Ledger button */}
                        <AB icon={<List size={9}/>} label="Ledger" color="gray" onClick={()=>setLedgerFor(s)}/>
                        <AB icon={<Edit2 size={9}/>} label="Edit" color="blue" onClick={()=>setEditItem(s)}/>
                        <AB icon={<Trash2 size={9}/>} label="Delete" color="red" onClick={()=>setConfirmDelete(s)}/>
                        <AB icon={s.is_active!==false?<ToggleRight size={9}/>:<ToggleLeft size={9}/>}
                          label={s.is_active!==false?'Deactivate':'Activate'}
                          color={s.is_active!==false?'amber':'green'}
                          onClick={()=>toggleActive(s.id,s.is_active!==false)}/>
                        <AB icon={<PackagePlus size={9}/>} label={grnFor?.id===s.id?'Close GRN':'GRN'} color="teal"
                          onClick={()=>setGrnFor(grnFor?.id===s.id?null:s)}/>
                      </div>
                    </td>
                  </tr>
                  {grnFor?.id===s.id&&(
                    <tr key={`grn-${s.id}`}>
                      <td colSpan={5} className="p-0">
                        <GRNForm supplier={s} onClose={()=>setGrnFor(null)} onCreated={handleGRNCreated}/>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">
          {filtered.length} of {suppliers.length} suppliers
        </div>
      </div>
    </div>
  )
}
