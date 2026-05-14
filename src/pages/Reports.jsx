import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { Download } from 'lucide-react'

// ── Shared helpers ────────────────────────────────────────────
const fmt    = n => `EGP ${Number(n||0).toLocaleString('en-EG',{minimumFractionDigits:0,maximumFractionDigits:0})}`
const fmtPct = n => `${Number(n||0).toFixed(1)}%`
const MONTHS  = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function KPI({ label, value, sub, color }) {
  return (
    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
      <p className="text-[10px] text-gray-500 mb-1">{label}</p>
      <p className={`text-xl font-medium ${color||'text-gray-900'}`}>{value}</p>
      {sub && <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

function SectionHead({ title, children }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-sm font-medium text-gray-900">{title}</h2>
      {children}
    </div>
  )
}

// ── Lightweight bar renderer (no library needed) ──────────────
function MiniBar({ pct, color }) {
  return (
    <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-500 ${color||'bg-primary'}`}
        style={{ width:`${Math.max(pct,0)}%` }}/>
    </div>
  )
}

// ── Monthly bar chart via canvas ──────────────────────────────
function MonthlyChart({ data, label, color }) {
  const max = Math.max(...data.map(d=>d.value), 1)
  return (
    <div className="space-y-1">
      {data.map((d,i) => (
        <div key={i} className="flex items-center gap-2 group">
          <span className="text-[10px] text-gray-400 w-6 flex-shrink-0 text-right">{d.label}</span>
          <div className="flex-1 h-5 bg-gray-100 rounded overflow-hidden relative">
            <div className={`h-full rounded transition-all duration-500 ${color||'bg-primary'}`}
              style={{ width:`${(d.value/max)*100}%` }}/>
            <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] font-medium text-gray-600 opacity-0 group-hover:opacity-100 transition-opacity">
              {fmt(d.value)}
            </span>
          </div>
          <span className="text-[10px] text-gray-500 w-20 text-right flex-shrink-0">{fmt(d.value)}</span>
        </div>
      ))}
    </div>
  )
}

// ── Export P&L CSV ────────────────────────────────────────────
function exportPL(data) {
  const h = ['Period','Revenue (EGP)','COGS (EGP)','Gross Profit (EGP)','Margin %'].join(',')
  const rows = data.map(r => [
    r.month, r.revenue.toFixed(2), r.cogs.toFixed(2),
    (r.revenue-r.cogs).toFixed(2),
    r.revenue>0?((r.revenue-r.cogs)/r.revenue*100).toFixed(1):0
  ].join(','))
  const blob = new Blob([[h,...rows].join('\n')],{type:'text/csv'})
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href=url; a.download=`pl_${new Date().toISOString().slice(0,10)}.csv`; a.click()
  URL.revokeObjectURL(url)
}

export default function Reports() {
  const [loading, setLoading] = useState(true)
  const [period,  setPeriod]  = useState('12') // months back

  // Raw data state
  const [plData,        setPLData]        = useState([])  // monthly revenue + cogs
  const [topProducts,   setTopProducts]   = useState([])
  const [catBreakdown,  setCatBreakdown]  = useState([])
  const [summary,       setSummary]       = useState({
    revenue:0, cogs:0, grossProfit:0, margin:0,
    invoiceCount:0, avgInvoice:0,
    poTotal:0, inventoryValue:0,
  })

  useEffect(() => { load() }, [period])

  async function load() {
    setLoading(true)
    const since = new Date()
    since.setMonth(since.getMonth() - parseInt(period))
    const sinceISO = since.toISOString()

    // Confirmed sales orders with items
    const { data: orders } = await supabase
      .from('sales_orders')
      .select(`
        id, grand_total, subtotal, discount_amount, created_at,
        sales_order_items(quantity, unit_price, cost_price,
          products(name_en, categories(name_en)))
      `)
      .eq('status','confirmed')
      .gte('created_at', sinceISO)
      .order('created_at', { ascending: true })

    // Delivered POs for cost reference
    const { data: posData } = await supabase
      .from('purchase_orders')
      .select('id, created_at, purchase_order_items(quantity, unit_cost)')
      .eq('status','delivered')
      .gte('created_at', sinceISO)

    // Inventory current value
    const { data: products } = await supabase
      .from('products')
      .select('quantity, cost_price, sale_price, name_en, categories(name_en)')

    // ── Compute monthly P&L ──────────────────────────────────
    const monthlyMap = {}
    ;(orders||[]).forEach(o => {
      const d   = new Date(o.created_at)
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
      const lbl = `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`
      if (!monthlyMap[key]) monthlyMap[key] = { label:lbl, revenue:0, cogs:0 }
      const rev  = o.grand_total || o.subtotal || 0
      const cogs = (o.sales_order_items||[]).reduce((s,i)=>s+(i.quantity||0)*(i.cost_price||0),0)
      monthlyMap[key].revenue += rev
      monthlyMap[key].cogs    += cogs
    })
    const plMonthly = Object.entries(monthlyMap)
      .sort(([a],[b])=>a.localeCompare(b))
      .map(([,v])=>v)
    setPLData(plMonthly)

    // ── Summary KPIs ─────────────────────────────────────────
    const totalRevenue = (orders||[]).reduce((s,o)=>s+(o.grand_total||o.subtotal||0),0)
    const totalCOGS    = (orders||[]).reduce((s,o)=>
      s+(o.sales_order_items||[]).reduce((ss,i)=>ss+(i.quantity||0)*(i.cost_price||0),0),0)
    const grossProfit  = totalRevenue - totalCOGS
    const margin       = totalRevenue > 0 ? (grossProfit/totalRevenue)*100 : 0
    const invCount     = (orders||[]).length
    const avgInv       = invCount > 0 ? totalRevenue/invCount : 0
    const poTotal      = (posData||[]).reduce((s,po)=>
      s+(po.purchase_order_items||[]).reduce((ss,i)=>ss+(i.quantity||0)*(i.unit_cost||0),0),0)
    const invValue     = (products||[]).reduce((s,p)=>s+(p.quantity||0)*(p.cost_price||0),0)
    setSummary({ revenue:totalRevenue, cogs:totalCOGS, grossProfit, margin, invoiceCount:invCount, avgInvoice:avgInv, poTotal, inventoryValue:invValue })

    // ── Top 10 products by revenue ────────────────────────────
    const prodMap = {}
    ;(orders||[]).forEach(o => {
      (o.sales_order_items||[]).forEach(i => {
        const name = i.products?.name_en || 'Unknown'
        if (!prodMap[name]) prodMap[name] = { revenue:0, qty:0, cogs:0 }
        prodMap[name].revenue += (i.quantity||0)*(i.unit_price||0)
        prodMap[name].qty     += (i.quantity||0)
        prodMap[name].cogs    += (i.quantity||0)*(i.cost_price||0)
      })
    })
    const topProds = Object.entries(prodMap)
      .map(([name,v])=>({name,...v, profit:v.revenue-v.cogs, margin:v.revenue>0?(v.revenue-v.cogs)/v.revenue*100:0}))
      .sort((a,b)=>b.revenue-a.revenue)
      .slice(0,10)
    setTopProducts(topProds)
    const maxRev = Math.max(...topProds.map(p=>p.revenue),1)
    topProds.forEach(p=>{ p.pct = (p.revenue/maxRev)*100 })

    // ── Category breakdown ────────────────────────────────────
    const catMap = {}
    ;(orders||[]).forEach(o => {
      (o.sales_order_items||[]).forEach(i => {
        const cat = i.products?.categories?.name_en || 'Uncategorised'
        if (!catMap[cat]) catMap[cat] = { revenue:0, qty:0 }
        catMap[cat].revenue += (i.quantity||0)*(i.unit_price||0)
        catMap[cat].qty     += (i.quantity||0)
      })
    })
    const catArr = Object.entries(catMap)
      .map(([name,v])=>({name,...v}))
      .sort((a,b)=>b.revenue-a.revenue)
    const catTotal = catArr.reduce((s,c)=>s+c.revenue,0)
    catArr.forEach(c=>{ c.pct = catTotal>0?(c.revenue/catTotal)*100:0 })
    setCatBreakdown(catArr)

    setLoading(false)
  }

  const CAT_COLORS = [
    'bg-blue-500','bg-teal-500','bg-purple-500','bg-amber-500',
    'bg-pink-500','bg-green-500','bg-red-500','bg-gray-500',
  ]

  if (loading) return <div className="text-xs text-gray-400 py-12 text-center">Loading reports…</div>

  return (
    <div className="space-y-6">

      {/* Period selector */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-sm font-medium text-gray-900">Reports & Analytics</h1>
        <div className="flex items-center gap-1">
          {[
            {v:'3',l:'3 months'},
            {v:'6',l:'6 months'},
            {v:'12',l:'12 months'},
            {v:'24',l:'2 years'},
          ].map(({v,l})=>(
            <button key={v} onClick={()=>setPeriod(v)}
              className={`h-7 px-3 rounded-lg text-xs border transition-colors
                ${period===v
                  ?'bg-primary text-white border-primary'
                  :'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* ── Summary KPIs ── */}
      <div>
        <p className="text-[10px] font-medium text-gray-400 uppercase tracking-wider mb-2">
          Summary — last {period} months
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KPI label="Total revenue"     value={fmt(summary.revenue)}      color="text-green-700"/>
          <KPI label="Cost of goods sold" value={fmt(summary.cogs)}         color="text-red-600"/>
          <KPI label="Gross profit"      value={fmt(summary.grossProfit)}   color={summary.grossProfit>=0?'text-green-700':'text-red-600'}/>
          <KPI label="Gross margin"      value={fmtPct(summary.margin)}     color={summary.margin>=30?'text-green-700':summary.margin>=15?'text-amber-600':'text-red-600'}/>
          <KPI label="Invoices issued"   value={summary.invoiceCount}/>
          <KPI label="Avg invoice value" value={fmt(summary.avgInvoice)}/>
          <KPI label="Total purchases"   value={fmt(summary.poTotal)}       color="text-red-600"/>
          <KPI label="Inventory value"   value={fmt(summary.inventoryValue)}/>
        </div>
      </div>

      {/* ── P&L monthly chart ── */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <SectionHead title="Monthly P&L — Revenue vs COGS vs Gross Profit">
          <button onClick={()=>exportPL(plData.map((d,i)=>({month:d.label,revenue:d.revenue,cogs:d.cogs})))}
            className="h-7 px-2.5 text-[10px] border border-gray-200 rounded-lg bg-white text-gray-600
                       hover:bg-gray-50 flex items-center gap-1">
            <Download size={11}/> Export CSV
          </button>
        </SectionHead>

        {plData.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">No confirmed invoices in this period</p>
        ) : (
          <div className="space-y-3">
            {/* Legend */}
            <div className="flex items-center gap-5 text-[11px] text-gray-500 mb-1">
              {[
                {label:'Revenue', cls:'bg-primary'},
                {label:'COGS',    cls:'bg-red-400'},
                {label:'Gross profit', cls:'bg-green-500'},
              ].map(({label,cls})=>(
                <span key={label} className="flex items-center gap-1.5">
                  <span className={`w-3 h-3 rounded-sm ${cls}`}/>
                  {label}
                </span>
              ))}
            </div>
            {/* Grouped bars */}
            {plData.map((row,i) => {
              const maxVal = Math.max(...plData.map(r=>r.revenue),1)
              const gp     = row.revenue - row.cogs
              return (
                <div key={i} className="flex items-center gap-2 group">
                  <span className="text-[10px] text-gray-400 w-10 flex-shrink-0 text-right">{row.label}</span>
                  <div className="flex-1 space-y-0.5">
                    {[
                      {val:row.revenue,   cls:'bg-primary/80',  lbl:'Rev'},
                      {val:row.cogs,      cls:'bg-red-400',     lbl:'COGS'},
                      {val:Math.max(gp,0),cls:'bg-green-500',   lbl:'GP'},
                    ].map(({val,cls,lbl})=>(
                      <div key={lbl} className="flex items-center gap-1.5 h-4">
                        <div className="flex-1 bg-gray-100 rounded overflow-hidden h-full relative">
                          <div className={`${cls} h-full rounded transition-all duration-500`}
                            style={{width:`${(val/maxVal)*100}%`}}/>
                        </div>
                        <span className="text-[10px] text-gray-500 w-24 text-right flex-shrink-0
                                         opacity-0 group-hover:opacity-100 transition-opacity">
                          {fmt(val)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="w-16 text-right flex-shrink-0">
                    <span className={`text-[10px] font-medium ${gp>=0?'text-green-600':'text-red-500'}`}>
                      {gp>=0?'+':''}{row.revenue>0?fmtPct((gp/row.revenue)*100):'0%'}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Two columns: top products + categories ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* Top products by revenue */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <SectionHead title="Top products by revenue"/>
          {topProducts.length===0?(
            <p className="text-xs text-gray-400 py-4 text-center">No data</p>
          ):(
            <div className="space-y-3">
              {topProducts.map((p,i)=>(
                <div key={i} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5">
                      <span className="text-gray-400 w-4 text-right flex-shrink-0">{i+1}</span>
                      <span className="font-medium text-gray-900 truncate max-w-[140px]">{p.name}</span>
                    </span>
                    <span className="text-gray-600 flex-shrink-0">{fmt(p.revenue)}</span>
                  </div>
                  <div className="flex items-center gap-2 pl-5">
                    <MiniBar pct={p.pct} color="bg-primary/70"/>
                    <span className={`text-[10px] flex-shrink-0 ${p.margin>=30?'text-green-600':p.margin>=10?'text-amber-600':'text-red-500'}`}>
                      {fmtPct(p.margin)} margin
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Category breakdown */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <SectionHead title="Revenue by category"/>
          {catBreakdown.length===0?(
            <p className="text-xs text-gray-400 py-4 text-center">No data</p>
          ):(
            <div className="space-y-3">
              {catBreakdown.map((c,i)=>(
                <div key={i} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-sm flex-shrink-0 ${CAT_COLORS[i%CAT_COLORS.length]}`}/>
                      <span className="font-medium text-gray-900 truncate max-w-[150px]">{c.name}</span>
                    </span>
                    <span className="text-gray-500 flex-shrink-0 ml-2">{fmtPct(c.pct)}</span>
                  </div>
                  <div className="flex items-center gap-2 pl-4">
                    <MiniBar pct={c.pct} color={CAT_COLORS[i%CAT_COLORS.length].replace('bg-','bg-').replace('-500','-400')}/>
                    <span className="text-[10px] text-gray-400 flex-shrink-0">{fmt(c.revenue)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Detailed P&L table ── */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <p className="text-xs font-medium text-gray-900">Monthly P&L detail</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-2.5 text-[10px] font-medium text-gray-500">Period</th>
                <th className="text-right px-4 py-2.5 text-[10px] font-medium text-gray-500">Revenue (EGP)</th>
                <th className="text-right px-4 py-2.5 text-[10px] font-medium text-gray-500">COGS (EGP)</th>
                <th className="text-right px-4 py-2.5 text-[10px] font-medium text-gray-500">Gross Profit (EGP)</th>
                <th className="text-right px-4 py-2.5 text-[10px] font-medium text-gray-500">Margin %</th>
              </tr>
            </thead>
            <tbody>
              {plData.length===0?(
                <tr><td colSpan={5} className="px-4 py-6 text-center text-xs text-gray-400">No confirmed invoices in this period</td></tr>
              ):plData.map((row,i)=>{
                const gp  = row.revenue - row.cogs
                const mgn = row.revenue>0?(gp/row.revenue)*100:0
                return(
                  <tr key={i} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-2.5 font-medium text-gray-900">{row.label}</td>
                    <td className="px-4 py-2.5 text-right text-green-700 font-medium">{fmt(row.revenue)}</td>
                    <td className="px-4 py-2.5 text-right text-red-600">{fmt(row.cogs)}</td>
                    <td className={`px-4 py-2.5 text-right font-medium ${gp>=0?'text-green-700':'text-red-600'}`}>{fmt(gp)}</td>
                    <td className={`px-4 py-2.5 text-right font-medium ${mgn>=30?'text-green-600':mgn>=15?'text-amber-600':'text-red-500'}`}>
                      {fmtPct(mgn)}
                    </td>
                  </tr>
                )
              })}
              {/* Totals row */}
              {plData.length>0&&(
                <tr className="bg-gray-50 border-t-2 border-gray-200">
                  <td className="px-4 py-2.5 font-medium text-gray-900">Total</td>
                  <td className="px-4 py-2.5 text-right font-medium text-green-700">{fmt(summary.revenue)}</td>
                  <td className="px-4 py-2.5 text-right font-medium text-red-600">{fmt(summary.cogs)}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${summary.grossProfit>=0?'text-green-700':'text-red-600'}`}>{fmt(summary.grossProfit)}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${summary.margin>=30?'text-green-600':summary.margin>=15?'text-amber-600':'text-red-500'}`}>{fmtPct(summary.margin)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  )
}
