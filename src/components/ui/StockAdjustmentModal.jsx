import { useState } from 'react'
import { X, AlertTriangle, TrendingUp, TrendingDown } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import Button from './Button'

const REASONS = [
  { value:'physical_count', label:'Physical count correction' },
  { value:'damage',         label:'Damage / write-off' },
  { value:'theft',          label:'Theft / loss' },
  { value:'expiry',         label:'Expiry' },
  { value:'correction',     label:'Data correction' },
  { value:'other',          label:'Other' },
]

export default function StockAdjustmentModal({ product, onClose, onAdjusted }) {
  const [newQty,  setNewQty]  = useState(String(product.quantity))
  const [reason,  setReason]  = useState('')
  const [notes,   setNotes]   = useState('')
  const [saving,  setSaving]  = useState(false)
  const [error,   setError]   = useState('')

  const current = product.quantity || 0
  const parsed  = parseInt(newQty)
  const delta   = isNaN(parsed) ? 0 : parsed - current
  const isValid = !isNaN(parsed) && parsed >= 0 && reason && parsed !== current

  async function handleSave(e) {
    e.preventDefault()
    if (!isValid) return
    setError('')
    setSaving(true)

    // 1. Update product quantity
    const { error: updateErr } = await supabase
      .from('products')
      .update({ quantity: parsed })
      .eq('id', product.id)

    if (updateErr) { setError(updateErr.message); setSaving(false); return }

    // 2. Write audit record to stock_adjustments
    const { error: logErr } = await supabase
      .from('stock_adjustments')
      .insert([{
        product_id:  product.id,
        qty_before:  current,
        qty_after:   parsed,
        reason,
        notes:       notes || null,
      }])

    if (logErr) {
      // Don't fail the whole operation if logging fails — just surface it
      console.error('Adjustment log error:', logErr.message)
    }

    setSaving(false)
    onAdjusted(parsed)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">

        {/* Header */}
        <div className="p-5 border-b border-gray-100 flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-gray-900">Adjust stock</p>
            <p className="text-[11px] text-gray-500 mt-0.5">{product.name_en || product.name_ar}</p>
            {product.sku && <p className="text-[10px] text-gray-400">SKU: {product.sku}</p>}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={17}/>
          </button>
        </div>

        {/* Current vs new */}
        <div className="px-5 pt-4 pb-2 flex items-center gap-4">
          <div className="flex-1 bg-gray-50 rounded-xl p-3 text-center">
            <p className="text-[10px] text-gray-500 mb-1">Current stock</p>
            <p className="text-2xl font-medium text-gray-900">{current}</p>
          </div>
          <div className="flex flex-col items-center gap-1">
            {delta > 0
              ? <TrendingUp size={20} className="text-green-500"/>
              : delta < 0
                ? <TrendingDown size={20} className="text-red-500"/>
                : <div className="w-5 h-0.5 bg-gray-300"/>
            }
            <span className={`text-sm font-medium ${delta>0?'text-green-600':delta<0?'text-red-600':'text-gray-400'}`}>
              {delta>0?'+':''}{isNaN(delta)?'—':delta}
            </span>
          </div>
          <div className="flex-1 bg-blue-50 rounded-xl p-3 text-center">
            <p className="text-[10px] text-blue-500 mb-1">New stock</p>
            <p className="text-2xl font-medium text-blue-700">{isNaN(parsed)?'—':parsed}</p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSave} className="p-5 space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              New quantity *
            </label>
            <input
              type="number" min="0" value={newQty}
              onChange={e => setNewQty(e.target.value)}
              className="w-full h-9 border border-gray-200 rounded-lg px-3 text-sm
                         focus:outline-none focus:border-primary"
              placeholder="Enter actual quantity"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              Reason *
            </label>
            <select value={reason} onChange={e=>setReason(e.target.value)} required
              className="w-full h-9 border border-gray-200 rounded-lg px-3 text-sm
                         bg-white focus:outline-none focus:border-primary">
              <option value="">— Select reason —</option>
              {REASONS.map(r=>(
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-gray-600 mb-1">
              Notes <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <input value={notes} onChange={e=>setNotes(e.target.value)}
              placeholder="e.g. Annual stocktake — bin A3"
              className="w-full h-9 border border-gray-200 rounded-lg px-3 text-sm
                         focus:outline-none focus:border-primary"/>
          </div>

          {/* Warning for large adjustments */}
          {Math.abs(delta) > 20 && isValid && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              <AlertTriangle size={13} className="text-amber-500 flex-shrink-0 mt-0.5"/>
              <p className="text-[11px] text-amber-700">
                Large adjustment of {delta>0?'+':''}{delta} units. Please confirm this is correct.
              </p>
            </div>
          )}

          {error && (
            <p className="text-[11px] text-red-500 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
          )}

          <div className="flex gap-2 pt-1">
            <Button type="submit" variant="primary" size="md"
              disabled={!isValid || saving} className="flex-1">
              {saving ? 'Saving…' : 'Save adjustment'}
            </Button>
            <Button type="button" variant="default" size="md" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
