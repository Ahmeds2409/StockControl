import { useState, useEffect } from 'react'
import { Plus, Edit2, Download, Search, AlertTriangle, BookOpen, X, SlidersHorizontal } from 'lucide-react'
import { useInventory } from '../hooks/useInventory'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import Card from '../components/ui/Card'
import Button from '../components/ui/Button'
import ProductForm from '../components/forms/ProductForm'
import ProductLedger from '../components/ui/ProductLedger'
import StockAdjustmentModal from '../components/ui/StockAdjustmentModal'

const CM = {
  blue:   'border-blue-200   bg-blue-50   text-blue-700   hover:bg-blue-100',
  purple: 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100',
  amber:  'border-amber-200  bg-amber-50  text-amber-700  hover:bg-amber-100',
  gray:   'border-gray-200   bg-gray-50   text-gray-600   hover:bg-gray-100',
}
function AB({ icon, label, color = 'gray', onClick }) {
  return (
    <button onClick={onClick} title={label}
      className={`h-6 px-1.5 text-[10px] border rounded flex items-center gap-1
                  transition-colors ${CM[color]}`}>
      {icon} {label}
    </button>
  )
}

function exportCSV(products, lang) {
  const nameKey = lang === 'ar' ? 'name_ar' : 'name_en'
  const h = ['SKU','Name','Category','Qty','Cost (EGP)','Price (EGP)','Profit (EGP)','Margin %','Location'].join(',')
  const rows = products.map(p => {
    const profit = (p.sale_price||0) - (p.cost_price||0)
    const margin = p.sale_price > 0 ? Math.round((profit/p.sale_price)*100) : 0
    return [
      `"${p.sku||''}"`, `"${p[nameKey]||p.name_en||''}"`,
      `"${p.categories?.name_en||''}"`,
      p.quantity, p.cost_price||0, p.sale_price||0,
      profit.toFixed(2), margin, `"${p.location||''}"`,
    ].join(',')
  })
  const blob = new Blob([[h,...rows].join('\n')], {type:'text/csv'})
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = `inventory_${new Date().toISOString().slice(0,10)}.csv`
  a.click(); URL.revokeObjectURL(url)
}

export default function Inventory() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language

  const { products, lowStockProducts, loading, error, addProduct, updateProduct, refetch } = useInventory()

  const [categories,  setCategories]  = useState([])
  const [search,      setSearch]      = useState('')
  const [catFilter,   setCatFilter]   = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [showForm,    setShowForm]    = useState(false)
  const [editItem,    setEditItem]    = useState(null)
  const [ledgerFor,   setLedgerFor]   = useState(null)
  const [adjustFor,   setAdjustFor]   = useState(null)  // INV-04
  const [toast,       setToast]       = useState(null)

  useEffect(() => {
    supabase.from('categories').select('id,name_en,name_ar').order('name_en')
      .then(({ data }) => setCategories(data || []))
  }, [])

  function showToast(msg, type='success') {
    setToast({msg,type}); setTimeout(()=>setToast(null),3500)
  }

  const nameKey = lang === 'ar' ? 'name_ar' : 'name_en'

  const filtered = products.filter(p => {
    const ms  = !search ||
      (p[nameKey]||p.name_en||'').toLowerCase().includes(search.toLowerCase()) ||
      (p.sku||'').toLowerCase().includes(search.toLowerCase())
    const mc  = catFilter === 'all' || p.category_id === catFilter
    const mst = stockFilter === 'all'  ? true
              : stockFilter === 'low'  ? p.quantity <= (p.low_stock_threshold || 5)
              : stockFilter === 'zero' ? p.quantity === 0 : true
    return ms && mc && mst
  })

  if (loading) return (
    <div className="text-xs text-gray-400 py-8 text-center">Loading inventory…</div>
  )

  // Product ledger drill-in
  if (ledgerFor) return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="md" onClick={() => setLedgerFor(null)}>← Back</Button>
        <div>
          <h2 className="text-sm font-medium text-gray-900">
            {ledgerFor[nameKey] || ledgerFor.name_en} — Stock Ledger
          </h2>
          <p className="text-[10px] text-gray-400">
            SKU: {ledgerFor.sku || '—'} · Current stock: {ledgerFor.quantity}
          </p>
        </div>
        {/* Allow adjusting from ledger view too */}
        <Button variant="default" size="sm" className="ml-auto"
          onClick={() => setAdjustFor(ledgerFor)}>
          <SlidersHorizontal size={12}/> Adjust stock
        </Button>
      </div>
      {adjustFor && (
        <StockAdjustmentModal
          product={adjustFor}
          onClose={() => setAdjustFor(null)}
          onAdjusted={newQty => {
            setAdjustFor(null)
            showToast(`Stock adjusted to ${newQty} units`)
            refetch?.()
            // Update the ledgerFor quantity locally so header reflects it
            setLedgerFor(prev => ({ ...prev, quantity: newQty }))
          }}
        />
      )}
      <ProductLedger productId={ledgerFor.id} productName={ledgerFor[nameKey]||ledgerFor.name_en}/>
    </div>
  )

  return (
    <div className="space-y-4">

      {/* Toast */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg
          ${toast.type==='error'?'bg-red-600 text-white':'bg-green-600 text-white'}`}>
          {toast.msg}
        </div>
      )}

      {/* Stock adjustment modal */}
      {adjustFor && !ledgerFor && (
        <StockAdjustmentModal
          product={adjustFor}
          onClose={() => setAdjustFor(null)}
          onAdjusted={newQty => {
            setAdjustFor(null)
            showToast(`Stock adjusted to ${newQty} units`)
            refetch?.()
          }}
        />
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center gap-2 text-xs text-red-700">
          <AlertTriangle size={13}/> {error}
        </div>
      )}

      {/* Add / Edit form */}
      {(showForm || editItem) && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-xs font-medium">{editItem ? 'Edit product' : 'Add new product'}</h3>
            <Button variant="ghost" size="sm"
              onClick={() => { setShowForm(false); setEditItem(null) }}>
              <X size={12}/> Close
            </Button>
          </div>
          <div className="p-4">
            <ProductForm
              initial={editItem || {}}
              categories={categories}
              onSuccess={() => { setShowForm(false); setEditItem(null) }}
              onCancel={() => { setShowForm(false); setEditItem(null) }}
              onSave={editItem
                ? data => updateProduct(editItem.id, data)
                : data => addProduct(data)}
            />
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 max-w-64">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400"/>
          <input value={search} onChange={e=>setSearch(e.target.value)}
            placeholder="Search product or SKU…"
            className="w-full h-8 pl-7 pr-3 border border-gray-200 rounded-lg text-xs bg-white
                       focus:outline-none focus:border-primary"/>
        </div>

        <select value={catFilter} onChange={e=>setCatFilter(e.target.value)}
          className="h-8 border border-gray-200 rounded-lg px-2.5 text-xs bg-white focus:outline-none">
          <option value="all">All categories</option>
          {categories.map(c=>(
            <option key={c.id} value={c.id}>
              {lang==='ar' ? (c.name_ar||c.name_en) : c.name_en}
            </option>
          ))}
        </select>

        <div className="flex gap-1">
          {[
            {k:'all',  l:'All'},
            {k:'low',  l:`Low stock (${lowStockProducts.length})`},
            {k:'zero', l:'Out of stock'},
          ].map(({k,l})=>(
            <button key={k} onClick={()=>setStockFilter(k)}
              className={`h-7 px-2.5 rounded-lg text-xs border transition-colors
                ${stockFilter===k
                  ?'bg-primary text-white border-primary'
                  :'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
              {l}
            </button>
          ))}
        </div>

        <div className="ml-auto flex gap-2">
          <button onClick={()=>exportCSV(filtered,lang)}
            className="h-8 px-3 text-xs border border-gray-200 rounded-lg bg-white text-gray-600
                       hover:bg-gray-50 flex items-center gap-1.5">
            <Download size={12}/> Export CSV
          </button>
          {!showForm && !editItem && (
            <Button variant="primary" size="md" onClick={()=>setShowForm(true)}>
              <Plus size={12}/> Add product
            </Button>
          )}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label:'Total products',        value: products.length },
          { label:'Low stock alerts',      value: lowStockProducts.length,
            cls: lowStockProducts.length>0 ? 'text-red-600' : '' },
          { label:'Inventory value (cost)',
            value:`EGP ${products.reduce((s,p)=>s+(p.quantity||0)*(p.cost_price||0),0).toLocaleString()}` },
          { label:'Retail value',
            value:`EGP ${products.reduce((s,p)=>s+(p.quantity||0)*(p.sale_price||0),0).toLocaleString()}` },
        ].map(({label,value,cls})=>(
          <div key={label} className="bg-gray-50 rounded-xl p-3 border border-gray-100">
            <p className="text-[10px] text-gray-500 mb-1">{label}</p>
            <p className={`text-sm font-medium ${cls||'text-gray-900'}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Products table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Product</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden sm:table-cell">SKU</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500 hidden md:table-cell">Category</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500">Stock</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500 hidden md:table-cell">Cost</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500 hidden md:table-cell">Price</th>
                <th className="text-right px-3 py-2 text-[10px] font-medium text-gray-500 hidden lg:table-cell">Margin</th>
                <th className="text-left px-3 py-2 text-[10px] font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length===0?(
                <tr><td colSpan={8} className="px-3 py-8 text-center text-xs text-gray-400">
                  {products.length===0 ? 'No products yet.' : 'No products match the filter.'}
                </td></tr>
              ):filtered.map(p=>{
                const profit = (p.sale_price||0)-(p.cost_price||0)
                const margin = p.sale_price>0 ? Math.round((profit/p.sale_price)*100) : 0
                const isLow  = p.quantity>0 && p.quantity<=(p.low_stock_threshold||5)
                const isZero = p.quantity===0
                return(
                  <tr key={p.id}
                    className={`border-b border-gray-100 hover:bg-gray-50 transition-colors
                      ${isZero?'bg-red-50/30':isLow?'bg-amber-50/20':''}`}>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-gray-900">{p[nameKey]||p.name_en}</p>
                      {lang!=='ar'&&p.name_ar&&<p className="text-[10px] text-gray-400">{p.name_ar}</p>}
                      {p.location&&<p className="text-[10px] text-gray-400">{p.location}</p>}
                    </td>
                    <td className="px-3 py-2.5 hidden sm:table-cell font-mono text-[10px] text-gray-500">
                      {p.sku||'—'}
                    </td>
                    <td className="px-3 py-2.5 hidden md:table-cell text-gray-500">
                      {p.categories?.name_en||'—'}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span className={`font-bold ${isZero?'text-red-600':isLow?'text-amber-600':'text-gray-900'}`}>
                        {p.quantity}
                      </span>
                      {isZero&&<span className="ml-1 text-[9px] text-red-500">Out</span>}
                      {!isZero&&isLow&&<span className="ml-1 text-[9px] text-amber-500">Low</span>}
                    </td>
                    <td className="px-3 py-2.5 hidden md:table-cell text-right text-gray-600">
                      {(p.cost_price||0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 hidden md:table-cell text-right font-medium text-gray-900">
                      {(p.sale_price||0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 hidden lg:table-cell text-right">
                      <span className={margin>0?'text-green-600':margin<0?'text-red-500':'text-gray-400'}>
                        {margin}%
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        <AB icon={<Edit2 size={9}/>} label="Edit" color="blue"
                          onClick={()=>setEditItem(p)}/>
                        {/* INV-04: Adjust stock button */}
                        <AB icon={<SlidersHorizontal size={9}/>} label="Adjust" color="amber"
                          onClick={()=>setAdjustFor(p)}/>
                        <AB icon={<BookOpen size={9}/>} label="Ledger" color="purple"
                          onClick={()=>setLedgerFor(p)}/>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-gray-100 text-[10px] text-gray-400">
          {filtered.length} of {products.length} products
        </div>
      </Card>
    </div>
  )
}
