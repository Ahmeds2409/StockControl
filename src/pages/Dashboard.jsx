import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useInventory } from '../hooks/useInventory'
import MetricCard from '../components/ui/MetricCard'
import Card, { CardHeader, CardTitle, CardBody } from '../components/ui/Card'

export default function Dashboard() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { products, lowStockProducts } = useInventory()

  const productName = p =>
    lang === 'ar' ? (p.name_ar || p.name_en) : (p.name_en || p.name_ar)

  const totalInventoryValue = products.reduce(
    (s, p) => s + (p.quantity || 0) * (p.cost_price || 0), 0
  )
  const totalRetailValue = products.reduce(
    (s, p) => s + (p.quantity || 0) * (p.sale_price || 0), 0
  )
  const totalPotentialProfit = totalRetailValue - totalInventoryValue

  const topProducts = [...products]
    .sort((a, b) => (b.sale_price - b.cost_price) - (a.sale_price - a.cost_price))
    .slice(0, 5)

  return (
    <div className="space-y-4">

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard
          label="Total products"
          value={products.length}
          sub="in inventory"
        />
        <MetricCard
          label="Low stock alerts"
          value={lowStockProducts.length}
          sub="need restocking"
          valueColor={lowStockProducts.length > 0 ? 'text-red-600' : 'text-gray-900'}
        />
        <MetricCard
          label="Inventory cost value"
          value={`EGP ${totalInventoryValue.toLocaleString()}`}
          sub="at cost price"
        />
        <MetricCard
          label="Potential profit"
          value={`EGP ${totalPotentialProfit.toLocaleString()}`}
          sub="if all stock sold"
          valueColor="text-green-600"
        />
      </div>

      {/* Two column */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* Low stock */}
        <Card>
          <CardHeader>
            <CardTitle>Low stock alerts</CardTitle>
            <Link to="/inventory" className="text-[11px] text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardBody className="p-0">
            {lowStockProducts.length === 0 ? (
              <p className="px-4 py-5 text-xs text-gray-400 text-center">
                All products are well-stocked ✓
              </p>
            ) : lowStockProducts.slice(0, 6).map(p => (
              <div key={p.id}
                className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100 last:border-0">
                <div>
                  <p className="text-xs font-medium text-gray-900">{productName(p)}</p>
                  <p className="text-[10px] text-gray-400">{p.sku}</p>
                </div>
                <span className={`text-xs font-medium
                  ${p.quantity === 0 ? 'text-red-600' : 'text-amber-600'}`}>
                  {p.quantity === 0 ? 'Out of stock' : `Qty: ${p.quantity}`}
                </span>
              </div>
            ))}
          </CardBody>
        </Card>

        {/* Top margin products */}
        <Card>
          <CardHeader>
            <CardTitle>Top margin products</CardTitle>
            <Link to="/inventory" className="text-[11px] text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardBody className="p-0">
            {topProducts.map((p, i) => {
              const profit = p.sale_price - p.cost_price
              const margin = p.sale_price > 0
                ? Math.round((profit / p.sale_price) * 100)
                : 0
              return (
                <div key={p.id}
                  className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-100 last:border-0">
                  <span className="text-[10px] text-gray-400 w-4">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-900 truncate">{productName(p)}</p>
                    <div className="h-1.5 bg-gray-100 rounded-full mt-1 overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${Math.min(margin, 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs font-medium text-green-600">
                      EGP {profit.toLocaleString()}
                    </p>
                    <p className="text-[10px] text-gray-400">{margin}% margin</p>
                  </div>
                </div>
              )
            })}
          </CardBody>
        </Card>
      </div>

      {/* Quick nav cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { to:'/inventory', label:'Inventory',  color:'bg-blue-50   border-blue-100  text-blue-700',  count:`${products.length} products` },
          { to:'/customers', label:'Customers',  color:'bg-green-50  border-green-100 text-green-700', count:'View all' },
          { to:'/suppliers', label:'Suppliers',  color:'bg-purple-50 border-purple-100 text-purple-700',count:'View all' },
          { to:'/cash',      label:'Cash',       color:'bg-amber-50  border-amber-100 text-amber-700', count:'Cash ledger' },
        ].map(({ to, label, color, count }) => (
          <Link key={to} to={to}
            className={`rounded-xl border p-4 hover:shadow-sm transition-shadow ${color}`}>
            <p className="text-sm font-medium">{label}</p>
            <p className="text-[11px] opacity-70 mt-0.5">{count}</p>
          </Link>
        ))}
      </div>

    </div>
  )
}
