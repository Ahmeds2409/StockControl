import { useState } from 'react'
import { PDFDownloadLink, pdf } from '@react-pdf/renderer'
import { FileDown, Plus, Printer, X, Truck, CreditCard } from 'lucide-react'
import { useInvoices }  from '../hooks/useInvoices'
import { useCustomers } from '../hooks/useCustomers'
import { supabase }     from '../lib/supabase'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import { InvoicePDF } from '../components/pdf/InvoicePDF'

const EMPTY_ITEM = { product_id: '', quantity: 1, unit_price: '', cost_price: '' }

// Pill for payment status
function PayPill({ status }) {
  const cls =
    status === 'paid'    ? 'bg-green-50 text-green-700' :
    status === 'unpaid'  ? 'bg-red-50   text-red-700'   :
    status === 'pending' ? 'bg-amber-50 text-amber-700'  :
                           'bg-gray-100 text-gray-500'
  return (
    <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full capitalize ${cls}`}>
      {status}
    </span>
  )
}

// Pill for delivery status
function DelPill({ status }) {
  const cls = status === 'delivered'
    ? 'bg-green-50 text-green-700'
    : 'bg-amber-50 text-amber-700'
  return (
    <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full ${cls}`}>
      {status === 'delivered' ? 'Delivered' : 'Pending delivery'}
    </span>
  )
}

export default function Invoices() {
  const {
    invoices, loading,
    updatePaymentStatus, updateDeliveryStatus,
    createInvoice, getNextInvoiceNumber,
  } = useInvoices()
  const { customers } = useCustomers()

  const [filter,     setFilter]     = useState('all')
  const [search,     setSearch]     = useState('')
  const [pdfLangs,   setPdfLangs]   = useState({})
  const [showForm,   setShowForm]   = useState(false)
  const [products,   setProducts]   = useState([])
  const [items,      setItems]      = useState([{ ...EMPTY_ITEM }])
  const [form,       setForm]       = useState({ customer_id: '', notes: '', language: 'en' })
  const [saving,     setSaving]     = useState(false)
  const [error,      setError]      = useState('')
  const [nextNum,    setNextNum]    = useState('INV-....')
  const [newInvoice, setNewInvoice] = useState(null)
  const [printing,   setPrinting]   = useState(false)

  // Pre-filled customer (from Customers page → Invoice button)
  const [preCustomer, setPreCustomer] = useState(null)

  // Expose openForm so parent can call with a customer
  // Usage: window.__openInvoiceForm({ id, name }) from Customers page
  if (typeof window !== 'undefined') {
    window.__openInvoiceForm = (customer) => {
      setPreCustomer(customer)
      openForm(customer?.id)
    }
  }

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const getLang = id  => pdfLangs[id] || 'en'
  const setLang = (id, l) => setPdfLangs(p => ({ ...p, [id]: l }))

  async function openForm(preselectedCustomerId) {
    const [prods, num] = await Promise.all([
      supabase.from('products').select('id,name_en,name_ar,sku,sale_price,cost_price').order('name_en'),
      getNextInvoiceNumber(),
    ])
    setProducts(prods.data || [])
    setNextNum(num)
    setForm({ customer_id: preselectedCustomerId || '', notes: '', language: 'en' })
    setItems([{ ...EMPTY_ITEM }])
    setShowForm(true)
    setNewInvoice(null)
    setError('')
  }

  function setItem(idx, key, val) {
    setItems(prev => {
      const next = [...prev]
      next[idx] = { ...next[idx], [key]: val }
      if (key === 'product_id') {
        const p = products.find(p => p.id === val)
        if (p) { next[idx].unit_price = p.sale_price; next[idx].cost_price = p.cost_price }
      }
      return next
    })
  }

  const grandTotal = items.reduce(
    (s, i) => s + (parseFloat(i.unit_price)||0) * (parseInt(i.quantity)||0), 0
  )

  async function handleCreateInvoice(e) {
    e.preventDefault()
    setError('')
    if (!form.customer_id) { setError('Please select a customer.'); return }
    if (items.some(i => !i.product_id || !i.quantity || !i.unit_price)) {
      setError('All rows need a product, quantity and price.'); return
    }
    setSaving(true)
    const invoiceItems = items.map(i => ({
      product_id: i.product_id,
      quantity:   parseInt(i.quantity),
      unit_price: parseFloat(i.unit_price),
      cost_price: parseFloat(i.cost_price || 0),
    }))
    const { data, error: err } = await createInvoice(form, invoiceItems)
    setSaving(false)
    if (err) { setError(err.message); return }
    const customer = customers.find(c => c.id === form.customer_id)
    setNewInvoice({ ...data, customers: customer, invoice_items: invoiceItems })
    setShowForm(false)
    setPreCustomer(null)
  }

  async function handlePrint(invoice) {
    setPrinting(invoice.id)
    const lang  = getLang(invoice.id || 'new')
    const doc   = <InvoicePDF invoice={invoice} items={invoice.invoice_items||[]} customer={invoice.customers||{}} lang={lang}/>
    const blob  = await pdf(doc).toBlob()
    const url   = URL.createObjectURL(blob)
    const frame = document.createElement('iframe')
    frame.style.display = 'none'
    frame.src = url
    document.body.appendChild(frame)
    frame.onload = () => {
      frame.contentWindow.print()
      setTimeout(() => { document.body.removeChild(frame); URL.revokeObjectURL(url) }, 2000)
    }
    setPrinting(null)
  }

  const filtered = invoices.filter(inv => {
    const matchFilter = filter === 'all' || inv.status === filter
    const matchSearch = !search ||
      inv.invoice_number?.toLowerCase().includes(search.toLowerCase()) ||
      inv.customers?.name?.toLowerCase().includes(search.toLowerCase())
    return matchFilter && matchSearch
  })

  const counts = {
    all:     invoices.length,
    paid:    invoices.filter(i => i.status === 'paid').length,
    unpaid:  invoices.filter(i => i.status === 'unpaid').length,
    pending: invoices.filter(i => i.status === 'pending').length,
  }

  if (loading) return <div className="text-xs text-gray-400 py-8 text-center">Loading invoices...</div>

  return (
    <div className="space-y-4">

      {/* New invoice success banner */}
      {newInvoice && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-medium text-green-800">
              Invoice {newInvoice.invoice_number} created — choose output:
            </p>
            <button onClick={() => setNewInvoice(null)} className="text-green-500 hover:text-green-700">
              <X size={14}/>
            </button>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex gap-1">
              {['en','ar'].map(l => (
                <button key={l} onClick={() => setLang(newInvoice.id||'new', l)}
                  className={`h-6 px-2 rounded text-[10px] border transition-colors
                    ${getLang(newInvoice.id||'new')===l ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-200'}`}>
                  {l==='en'?'English':'عربي'}
                </button>
              ))}
            </div>
            <Button variant="default" size="md" disabled={printing===newInvoice.id}
              onClick={() => handlePrint(newInvoice)}>
              <Printer size={12}/> Print
            </Button>
            <PDFDownloadLink
              document={<InvoicePDF invoice={newInvoice} items={newInvoice.invoice_items||[]} customer={newInvoice.customers||{}} lang={getLang(newInvoice.id||'new')}/>}
              fileName={`invoice-${newInvoice.invoice_number}.pdf`}>
              {({ loading: pl }) => (
                <Button variant="primary" size="md" disabled={pl}>
                  <FileDown size={12}/> {pl ? 'Building...' : 'Download PDF'}
                </Button>
              )}
            </PDFDownloadLink>
          </div>
        </div>
      )}

      {/* New invoice form */}
      {showForm && (
        <Card>
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-medium text-gray-900">New sales invoice — {nextNum}</h3>
              {preCustomer && (
                <p className="text-[10px] text-green-600 mt-0.5">
                  Customer: {preCustomer.name}
                </p>
              )}
            </div>
            <Button variant="ghost" size="sm"
              onClick={() => { setShowForm(false); setPreCustomer(null); setError('') }}>
              ✕ Close
            </Button>
          </div>
          <form className="p-4 space-y-4" onSubmit={handleCreateInvoice}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Customer *</label>
                <select value={form.customer_id} onChange={e => setF('customer_id', e.target.value)} required
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary">
                  <option value="">— Select customer —</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-gray-500 mb-1">Invoice language</label>
                <select value={form.language} onChange={e => setF('language', e.target.value)}
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary">
                  <option value="en">English</option>
                  <option value="ar">Arabic / عربي</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-gray-500 mb-1">Notes — optional</label>
                <input value={form.notes} onChange={e => setF('notes', e.target.value)}
                  className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"/>
              </div>
            </div>

            {/* Line items */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] font-medium text-gray-700">Invoice items</p>
                <Button type="button" variant="ghost" size="sm"
                  onClick={() => setItems(p => [...p, { ...EMPTY_ITEM }])}>
                  <Plus size={11}/> Add line
                </Button>
              </div>
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Product</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-16">Qty</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-28">Price (EGP)</th>
                      <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-28">Subtotal</th>
                      <th className="w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => {
                      const sub = (parseFloat(item.unit_price)||0) * (parseInt(item.quantity)||0)
                      return (
                        <tr key={idx} className="border-t border-gray-100">
                          <td className="px-2 py-1.5">
                            <select value={item.product_id} onChange={e => setItem(idx,'product_id',e.target.value)}
                              className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs bg-white focus:outline-none">
                              <option value="">— Select —</option>
                              {products.map(p => <option key={p.id} value={p.id}>{p.name_en}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-1.5">
                            <input type="number" min="1" value={item.quantity}
                              onChange={e => setItem(idx,'quantity',e.target.value)}
                              className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs text-center focus:outline-none"/>
                          </td>
                          <td className="px-2 py-1.5">
                            <input type="number" min="0" step="0.01" value={item.unit_price}
                              onChange={e => setItem(idx,'unit_price',e.target.value)}
                              className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs focus:outline-none"/>
                          </td>
                          <td className="px-2 py-1.5 font-medium text-gray-900">EGP {sub.toLocaleString()}</td>
                          <td className="px-1 py-1.5">
                            {items.length > 1 &&
                              <button type="button" onClick={() => setItems(p => p.filter((_,i) => i !== idx))}
                                className="text-red-400 hover:text-red-600 p-1">
                                <X size={11}/>
                              </button>}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end mt-2 px-3 py-2 bg-gray-50 rounded-lg">
                <span className="text-xs text-gray-500">Total:
                  <span className="text-sm font-medium text-gray-900 ml-2">EGP {grandTotal.toLocaleString()}</span>
                </span>
              </div>
            </div>

            {error && <p className="text-[11px] text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
            <Button type="submit" variant="primary" size="md" disabled={saving} className="w-full">
              {saving ? 'Creating...' : 'Create invoice'}
            </Button>
          </form>
        </Card>
      )}

      {/* Filter + toolbar */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {['all','paid','unpaid','pending'].map(s => (
          <button key={s} onClick={() => setFilter(s)}
            className={`h-7 px-3 rounded-lg text-xs border transition-colors capitalize
              ${filter===s ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
            {s} ({counts[s]})
          </button>
        ))}
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search invoice # or customer..."
          className="h-7 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary ml-1"/>
        {!showForm && (
          <Button variant="primary" size="md" className="ml-auto" onClick={() => openForm()}>
            <Plus size={12}/> New sales invoice
          </Button>
        )}
      </div>

      {/* Invoices table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Invoice #</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Customer</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Date</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">Total</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Payment</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Delivery</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Lang</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-3 py-8 text-center text-xs text-gray-400">No invoices found</td></tr>
              ) : filtered.map(inv => (
                <tr key={inv.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-3 py-2.5 font-medium text-gray-900">{inv.invoice_number}</td>
                  <td className="px-3 py-2.5 text-gray-700">{inv.customers?.name || '—'}</td>
                  <td className="px-3 py-2.5 hidden sm:table-cell text-gray-500">
                    {new Date(inv.created_at).toLocaleDateString('en-GB')}
                  </td>
                  <td className="px-3 py-2.5 hidden sm:table-cell font-medium text-gray-900">
                    EGP {Number(inv.total||0).toLocaleString()}
                  </td>

                  {/* Payment status + toggle */}
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1">
                      <PayPill status={inv.status}/>
                      {inv.status !== 'paid' && (
                        <button
                          onClick={() => updatePaymentStatus(inv.id, 'paid')}
                          title="Mark as paid"
                          className="h-5 px-1.5 text-[9px] border border-green-200 rounded bg-green-50 text-green-700 hover:bg-green-100 flex items-center gap-0.5 ml-1">
                          <CreditCard size={8}/> Pay
                        </button>
                      )}
                      {inv.status === 'paid' && (
                        <button
                          onClick={() => updatePaymentStatus(inv.id, 'unpaid')}
                          title="Mark as unpaid"
                          className="h-5 px-1.5 text-[9px] border border-amber-200 rounded bg-amber-50 text-amber-700 hover:bg-amber-100 ml-1">
                          Undo
                        </button>
                      )}
                    </div>
                  </td>

                  {/* Delivery status + toggle */}
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1">
                      <DelPill status={inv.delivery_status || 'pending'}/>
                      {(inv.delivery_status || 'pending') !== 'delivered' ? (
                        <button
                          onClick={() => updateDeliveryStatus(inv.id, 'delivered')}
                          title="Mark as delivered"
                          className="h-5 px-1.5 text-[9px] border border-green-200 rounded bg-green-50 text-green-700 hover:bg-green-100 flex items-center gap-0.5 ml-1">
                          <Truck size={8}/> Deliver
                        </button>
                      ) : (
                        <button
                          onClick={() => updateDeliveryStatus(inv.id, 'pending')}
                          title="Mark as pending"
                          className="h-5 px-1.5 text-[9px] border border-amber-200 rounded bg-amber-50 text-amber-700 hover:bg-amber-100 ml-1">
                          Undo
                        </button>
                      )}
                    </div>
                  </td>

                  {/* Language */}
                  <td className="px-3 py-2.5">
                    <div className="flex gap-1">
                      {['en','ar'].map(l => (
                        <button key={l} onClick={() => setLang(inv.id, l)}
                          className={`h-5 px-1.5 rounded text-[10px] border transition-colors
                            ${getLang(inv.id)===l ? 'bg-primary text-white border-primary' : 'bg-white text-gray-500 border-gray-200'}`}>
                          {l.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </td>

                  {/* Print + PDF */}
                  <td className="px-3 py-2.5">
                    <div className="flex gap-1">
                      <button onClick={() => handlePrint({ ...inv, invoice_items: inv.invoice_items||[] })}
                        disabled={printing === inv.id}
                        className="h-6 px-1.5 text-[10px] border border-gray-200 rounded bg-white text-gray-600 hover:bg-gray-50 flex items-center gap-1">
                        <Printer size={9}/> {printing===inv.id ? '...' : 'Print'}
                      </button>
                      <PDFDownloadLink
                        document={<InvoicePDF invoice={inv} items={inv.invoice_items||[]} customer={inv.customers||{}} lang={getLang(inv.id)}/>}
                        fileName={`invoice-${inv.invoice_number}-${getLang(inv.id)}.pdf`}>
                        {({ loading: pl }) => (
                          <button disabled={pl}
                            className="h-6 px-1.5 text-[10px] border border-blue-200 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 flex items-center gap-1">
                            <FileDown size={9}/> {pl ? '...' : 'PDF'}
                          </button>
                        )}
                      </PDFDownloadLink>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">
          {filtered.length} invoices
        </div>
      </Card>
    </div>
  )
}
