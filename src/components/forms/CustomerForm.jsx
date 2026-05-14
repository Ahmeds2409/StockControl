import { useState } from 'react'
import Button from '../ui/Button'

export default function CustomerForm({ initial = {}, onSuccess, onCancel, onSave }) {
  const [form, setForm] = useState({
    name:    initial.name    || '',
    email:   initial.email   || '',
    phone:   initial.phone   || '',
    address: initial.address || '',
  })
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Name is required.'); return }
    setSaving(true)
    const { error } = await onSave(form)
    setSaving(false)
    if (error) setError(error.message)
    else onSuccess()
  }

  const fields = [
    { key: 'name',    label: 'Full name *',      type: 'text',  required: true  },
    { key: 'email',   label: 'Email address',     type: 'email', required: false },
    { key: 'phone',   label: 'Phone number',      type: 'tel',   required: false },
    { key: 'address', label: 'Address',           type: 'text',  required: false },
  ]

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {fields.map(({ key, label, type, required }) => (
          <div key={key}>
            <label className="block text-[11px] text-gray-500 mb-1">{label}</label>
            <input
              type={type}
              value={form[key]}
              onChange={e => set(key, e.target.value)}
              required={required}
              className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs
                         focus:outline-none focus:border-primary bg-white"
            />
          </div>
        ))}
      </div>

      {error && <p className="text-[11px] text-red-500">{error}</p>}

      <div className="flex gap-2 pt-1">
        <Button type="submit" variant="primary" size="md" disabled={saving} className="flex-1">
          {saving ? 'Saving...' : initial.id ? 'Update customer' : 'Add customer'}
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
