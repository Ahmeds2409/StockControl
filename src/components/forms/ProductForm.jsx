import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../../lib/supabase'
import Button from '../ui/Button'

function Field({ label, value, onChange, type = 'text', required, dir, placeholder, readOnly }) {
  return (
    <div>
      <label className="block text-[11px] text-gray-500 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        dir={dir}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        readOnly={readOnly}
        className={`w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs text-gray-900 
                    focus:outline-none focus:border-primary transition-colors
                    ${readOnly ? 'bg-gray-50 text-gray-400' : 'bg-white'}`}
      />
    </div>
  )
}

export default function ProductForm({ onSuccess, onCancel, initial = {} }) {
  const { t } = useTranslation()
  const [categories, setCategories] = useState([])
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  const [form, setForm] = useState({
    sku:                  initial.sku                  || '',
    name_en:              initial.name_en              || '',
    name_ar:              initial.name_ar              || '',
    category_id:          initial.category_id          || '',
    quantity:             initial.quantity             ?? 0,
    cost_price:           initial.cost_price           || '',
    sale_price:           initial.sale_price           || '',
    location:             initial.location             || '',
    low_stock_threshold:  initial.low_stock_threshold  ?? 5,
  })

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const profit = form.sale_price && form.cost_price
    ? (parseFloat(form.sale_price) - parseFloat(form.cost_price)).toFixed(2)
    : null

  useEffect(() => {
    supabase.from('categories').select('id, name_en, name_ar').then(({ data }) => {
      setCategories(data || [])
    })
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!form.name_en.trim()) { setError('English name is required.'); return }
    if (!form.name_ar.trim()) { setError('Arabic name is required.'); return }
    setSaving(true)
    const payload = {
      ...form,
      quantity:            parseInt(form.quantity),
      cost_price:          parseFloat(form.cost_price),
      sale_price:          parseFloat(form.sale_price),
      low_stock_threshold: parseInt(form.low_stock_threshold),
      category_id:         form.category_id || null,
    }
    const { error } = initial.id
      ? await supabase.from('products').update(payload).eq('id', initial.id)
      : await supabase.from('products').insert([payload])
    setSaving(false)
    if (error) setError(error.message)
    else onSuccess()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <Field label={t('product.sku')} value={form.sku} onChange={v => set('sku', v)} required placeholder="e.g. CW-001" />

      {/* Bilingual name block */}
      <div className="border border-purple-200 rounded-xl p-3 bg-purple-50 space-y-2">
        <p className="text-[10px] font-medium text-purple-700 uppercase tracking-wide">
          Product name — both languages required
        </p>
        <Field
          label={t('product.name_en')}
          value={form.name_en}
          onChange={v => set('name_en', v)}
          required
          placeholder="e.g. Non-stick Frying Pan 28cm"
        />
        <Field
          label={t('product.name_ar')}
          value={form.name_ar}
          onChange={v => set('name_ar', v)}
          required
          dir="rtl"
          placeholder="مثال: مقلاة تيفال 28 سم"
        />
      </div>

      {/* Category */}
      <div>
        <label className="block text-[11px] text-gray-500 mb-1">{t('product.category')}</label>
        <select
          value={form.category_id}
          onChange={e => set('category_id', e.target.value)}
          className="w-full h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white text-gray-900 focus:outline-none focus:border-primary"
        >
          <option value="">— Select category —</option>
          {categories.map(c => (
            <option key={c.id} value={c.id}>{c.name_en} / {c.name_ar}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label={t('product.quantity')} type="number" value={form.quantity} onChange={v => set('quantity', v)} required />
        <Field label="Low stock threshold" type="number" value={form.low_stock_threshold} onChange={v => set('low_stock_threshold', v)} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label={t('product.cost_price') + ' (EGP)'} type="number" value={form.cost_price} onChange={v => set('cost_price', v)} required />
        <Field label={t('product.sale_price') + ' (EGP)'} type="number" value={form.sale_price} onChange={v => set('sale_price', v)} required />
      </div>

      {profit && (
        <p className="text-[11px] text-green-600 font-medium">
          {t('product.profit')}: EGP {profit}
        </p>
      )}

      <Field label={t('product.location')} value={form.location} onChange={v => set('location', v)} placeholder="e.g. Shelf A-3" />

      {error && <p className="text-[11px] text-red-500">{error}</p>}

      <div className="flex gap-2 pt-1">
        <Button type="submit" variant="primary" size="md" disabled={saving} className="flex-1">
          {saving ? t('common.loading') : initial.id ? t('common.save') : `${t('common.add')} product`}
        </Button>
        {onCancel && (
          <Button type="button" variant="default" size="md" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  )
}
