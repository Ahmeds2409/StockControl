import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  LayoutDashboard, Package, Users, FileText, RotateCcw,
  Truck, ShoppingCart, PackageX, Wallet, BarChart2, Settings, X
} from 'lucide-react'
import { useInventory } from '../../hooks/useInventory'

const NAV = [
  { to:'/dashboard',        icon:LayoutDashboard, key:'dashboard' },
  { to:'/inventory',        icon:Package,         key:'inventory', badge:'lowStock' },
  { to:'/customers',        icon:Users,           key:'customers' },
  { to:'/sales-orders',     icon:FileText,        key:'invoices' },
  { to:'/sales-returns',    icon:RotateCcw,       key:'sales_returns', color:'text-amber-600' },
  { to:'/suppliers',        icon:Truck,           key:'suppliers' },
  { to:'/purchase-orders',  icon:ShoppingCart,    key:'purchase_orders' },
  { to:'/purchase-returns', icon:PackageX,        key:'purchase_returns', color:'text-red-500' },
  { to:'/cash',             icon:Wallet,          key:'cash' },
  { to:'/reports',          icon:BarChart2,       key:'reports' },
  { to:'/settings',         icon:Settings,        key:'settings' },
]

export default function Sidebar({ open, onClose }) {
  const { t } = useTranslation()
  const { lowStockProducts } = useInventory()

  return (
    <>
      {open && <div className="fixed inset-0 bg-black/30 z-20 lg:hidden" onClick={onClose}/>}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-30 w-48 bg-gray-50 border-r border-gray-200
        flex flex-col py-3 transition-transform duration-200
        ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Logo */}
        <div className="flex items-center gap-2 px-3 pb-3 mb-1 border-b border-gray-200">
          <div className="w-7 h-7 bg-primary rounded-md flex items-center justify-center flex-shrink-0">
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-white">
              <path d="M2 2h5v5H2zm7 0h5v5H9zM2 9h5v5H2zm7 0h5v5H9z"/>
            </svg>
          </div>
          <div className="overflow-hidden">
            <p className="text-xs font-medium text-gray-900 truncate">StockControl</p>
            <p className="text-[10px] text-green-600 font-medium">Pro</p>
          </div>
          <button onClick={onClose} className="ml-auto lg:hidden text-gray-400 hover:text-gray-600">
            <X size={14}/>
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-1 space-y-0.5 mt-1 overflow-y-auto">
          {NAV.map(({ to, icon:Icon, key, badge, color }) => (
            <NavLink key={to} to={to} onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors
                 ${isActive
                   ? 'bg-white text-gray-900 font-medium shadow-sm border border-gray-200'
                   : 'text-gray-500 hover:bg-white hover:text-gray-900'}`
              }>
              <Icon size={13} className={`flex-shrink-0 ${color||''}`}/>
              <span className="flex-1 truncate">{t(`nav.${key}`)}</span>
              {badge==='lowStock' && lowStockProducts.length>0 && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">
                  {lowStockProducts.length}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>
    </>
  )
}
