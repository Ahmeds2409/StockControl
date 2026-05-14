import { useState } from 'react'
import Button from '../ui/Button'

const PAYMENT_TERMS = ['Net 30', 'Net 15', 'Net 60', 'Cash on delivery', '50% upfront']

export default function SupplierForm({ initial = {}, onSuccess, onCancel, onSave }) {
  const [form, setForm] = useState({
    name:           initial.name           || '',
    contact_person: initial.contact_person || '',
    email:          initial.email          || '',
    phone:          initial.phone          || '',
    payment_terms:  initial.payment_terms  || 'Net 30',
    lead_time_days: initial.lead_time_days ?? 7,
    status:         initial.status         || 'active',
  })
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Supplier name is required.'); return }
    setSaving(true)
    const { error } = await onSave(form)
    setSaving(false)
    if (error) setError(error.message)
    else onSuccess()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Supplier name *</label>
          <input
            value={form.name}
            onChange={e => set('name', e.target.value)}
            required
            className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Contact person</label>
          <input
            value={form.contact_person}
            onChange={e => set('contact_person', e.target.value)}
            className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Email</label>
          <input
            type="email"
            value={form.email}
            onChange={e => set('email', e.target.value)}
            className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Phone</label>
          <input
            type="tel"
            value={form.phone}
            onChange={e => set('phone', e.target.value)}
            className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Payment terms</label>
          <select
            value={form.payment_terms}
            onChange={e => set('payment_terms', e.target.value)}
            className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none focus:border-primary"
          >
            {PAYMENT_TERMS.map(t => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-gray-500 mb-1">Lead time (days)</label>
          <input
            type="number" min="1"
            value={form.lead_time_days}
            onChange={e => set('lead_time_days', parseInt(e.target.value))}
            className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {error && <p className="text-[11px] text-red-500">{error}</p>}

      <div className="flex gap-2 pt-1">
        <Button type="submit" variant="primary" size="md" disabled={saving} className="flex-1">
          {saving ? 'Saving...' : initial.id ? 'Update supplier' : 'Add supplier'}
        </Button>
        {onCancel && (
          <Button type="button" variant="default" size="md" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
