import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'

// Shows a warning if any item in the invoice exceeds available stock
export default function StockWarning({ items }) {
  const [checks, setChecks] = useState([])

  useEffect(() => {
    check()
  }, [JSON.stringify(items.map(i => ({ id: i.product_id, qty: i.quantity })))])

  async function check() {
    const validItems = items.filter(i => i.product_id && parseInt(i.quantity) > 0)
    if (!validItems.length) { setChecks([]); return }

    const ids = [...new Set(validItems.map(i => i.product_id))]
    const { data: products } = await supabase
      .from('products')
      .select('id, name_en, quantity')
      .in('id', ids)

    if (!products) return

    const map = Object.fromEntries(products.map(p => [p.id, p]))

    // Group items by product (multiple lines of same product)
    const totals = {}
    validItems.forEach(i => {
      totals[i.product_id] = (totals[i.product_id] || 0) + parseInt(i.quantity)
    })

    const results = Object.entries(totals).map(([pid, qty]) => {
      const p = map[pid]
      if (!p) return null
      return {
        product_id: pid,
        name:       p.name_en,
        required:   qty,
        available:  p.quantity,
        ok:         p.quantity >= qty,
      }
    }).filter(Boolean)

    setChecks(results)
  }

  const warnings = checks.filter(c => !c.ok)
  const allOk    = checks.length > 0 && warnings.length === 0

  if (checks.length === 0) return null

  return (
    <div className={`rounded-lg p-3 text-[11px] space-y-1
      ${warnings.length > 0
        ? 'bg-red-50 border border-red-200'
        : 'bg-green-50 border border-green-200'}`}>
      {warnings.length > 0 ? (
        <>
          <div className="flex items-center gap-1.5 font-medium text-red-700 mb-1">
            <AlertTriangle size={12}/> Insufficient stock for {warnings.length} item(s)
          </div>
          {warnings.map(w => (
            <div key={w.product_id} className="flex items-center justify-between text-red-600">
              <span className="truncate">{w.name}</span>
              <span className="ml-2 whitespace-nowrap font-medium">
                Need {w.required} — only {w.available} available
              </span>
            </div>
          ))}
        </>
      ) : (
        <div className="flex items-center gap-1.5 text-green-700 font-medium">
          <CheckCircle size={12}/> All items in stock
        </div>
      )}
    </div>
  )
}
