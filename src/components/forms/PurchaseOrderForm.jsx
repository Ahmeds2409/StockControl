import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import Button from '../ui/Button'
import { Trash2, Plus } from 'lucide-react'

const EMPTY_ITEM = { product_id: '', quantity: 1, unit_cost: '' }

export default function PurchaseOrderForm({ onSuccess, onCancel }) {
  const [suppliers,  setSuppliers]  = useState([])
  const [products,   setProducts]   = useState([])
  const [saving,     setSaving]     = useState(false)
  const [error,      setError]      = useState('')
  const [form, setForm] = useState({
    supplier_id:       '',
    expected_delivery: '',
    notes:             '',
  })
  const [items, setItems] = useState([{ ...EMPTY_ITEM }])

  useEffect(() => {
    supabase.from('suppliers').select('id, name').then(({ data }) => setSuppliers(data || []))
    supabase.from('products').select('id, name_en, name_ar, sku, cost_price').then(({ data }) => setProducts(data || []))
  }, [])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  function setItem(idx, k, v) {
    setItems(prev => {
      const next = [...prev]
      next[idx] = { ...next[idx], [k]: v }
      if (k === 'product_id') {
        const p = products.find(p => p.id === v)
        if (p) next[idx].unit_cost = p.cost_price
      }
      return next
    })
  }

  function addItem()      { setItems(prev => [...prev, { ...EMPTY_ITEM }]) }
  function removeItem(i)  { setItems(prev => prev.filter((_, idx) => idx !== i)) }

  const grandTotal = items.reduce(
    (s, i) => s + (parseFloat(i.unit_cost) || 0) * (parseInt(i.quantity) || 0), 0
  )

  // Generate next PO number
  async function getNextPoNumber() {
    const { data } = await supabase
      .from('purchase_orders')
      .select('po_number')
      .order('created_at', { ascending: false })
      .limit(1)
    if (data && data.length > 0) {
      const last = parseInt(data[0].po_number.replace('PO-', '')) || 0
      return `PO-${String(last + 1).padStart(4, '0')}`
    }
    return 'PO-0001'
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!form.supplier_id) { setError('Please select a supplier.'); return }
    if (items.some(i => !i.product_id || !i.quantity || !i.unit_cost)) {
      setError('All item fields are required.'); return
    }
    setSaving(true)
    const po_number = await getNextPoNumber()
    const { data: po, error: poErr } = await supabase
      .from('purchase_orders')
      .insert([{ ...form, po_number, status: 'submitted' }])
      .select().single()
    if (poErr) { setError(poErr.message); setSaving(false); return }
    const poItems = items.map(i => ({
      po_id:      po.id,
      product_id: i.product_id,
      quantity:   parseInt(i.quantity),
      unit_cost:  parseFloat(i.unit_cost),
    }))
    const { error: itemsErr } = await supabase.from('purchase_order_items').insert(poItems)
    setSaving(false)
    if (itemsErr) setError(itemsErr.message)
    else onSuccess()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Supplier & dates */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Supplier</label>
          <select
            value={form.supplier_id}
            onChange={e => set('supplier_id', e.target.value)}
            required
            className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary"
          >
            <option value="">— Select supplier —</option>
            {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Expected delivery</label>
          <input
            type="date"
            value={form.expected_delivery}
            onChange={e => set('expected_delivery', e.target.value)}
            className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Items table */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-[11px] font-medium text-gray-700">Order items</p>
          <Button type="button" variant="ghost" size="sm" onClick={addItem}>
            <Plus size={11} /> Add item
          </Button>
        </div>

        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Product</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-20">Qty</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-28">Unit cost (EGP)</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 w-28">Subtotal</th>
                <th className="w-8"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx} className="border-t border-gray-100">
                  <td className="px-2 py-1.5">
                    <select
                      value={item.product_id}
                      onChange={e => setItem(idx, 'product_id', e.target.value)}
                      className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs bg-white focus:outline-none"
                    >
                      <option value="">— Select —</option>
                      {products.map(p => (
                        <option key={p.id} value={p.id}>{p.name_en}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number" min="1"
                      value={item.quantity}
                      onChange={e => setItem(idx, 'quantity', e.target.value)}
                      className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs text-center focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number" min="0" step="0.01"
                      value={item.unit_cost}
                      onChange={e => setItem(idx, 'unit_cost', e.target.value)}
                      className="w-full h-7 border border-gray-200 rounded-md px-2 text-xs focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 font-medium text-green-700">
                    EGP {((parseFloat(item.unit_cost) || 0) * (parseInt(item.quantity) || 0)).toLocaleString()}
                  </td>
                  <td className="px-1 py-1.5">
                    {items.length > 1 && (
                      <button type="button" onClick={() => removeItem(idx)}
                        className="text-red-400 hover:text-red-600 p-1">
                        <Trash2 size={11} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end mt-2 px-3">
          <span className="text-xs text-gray-500 mr-3">Grand total:</span>
          <span className="text-sm font-medium text-green-700">EGP {grandTotal.toLocaleString()}</span>
        </div>
      </div>

      {/* Notes */}
      <div>
        <label className="block text-[11px] text-gray-500 mb-1">Notes (optional)</label>
        <textarea
          value={form.notes}
          onChange={e => set('notes', e.target.value)}
          rows={2}
          placeholder="Special instructions for the supplier..."
          className="w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs bg-white resize-none focus:outline-none focus:border-primary"
        />
      </div>

      {error && <p className="text-[11px] text-red-500">{error}</p>}

      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="md" disabled={saving} className="flex-1">
          {saving ? 'Submitting...' : 'Submit order'}
        </Button>
        {onCancel && (
          <Button type="button" variant="default" size="md" onClick={onCancel}>Cancel</Button>
        )}
      </div>
    </form>
  )
}
