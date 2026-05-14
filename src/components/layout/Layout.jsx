import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Sidebar from './Sidebar'
import Topbar  from './Topbar'

const TITLES = {
  '/dashboard':        'nav.dashboard',
  '/inventory':        'nav.inventory',
  '/customers':        'nav.customers',
  '/sales-orders':     'nav.invoices',
  '/sales-returns':    'nav.sales_returns',
  '/suppliers':        'nav.suppliers',
  '/purchase-orders':  'nav.purchase_orders',
  '/purchase-returns': 'nav.purchase_returns',
  '/cash':             'nav.cash',
  '/reports':          'nav.reports',
  '/settings':         'nav.settings',
}

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()
  const { t } = useTranslation()
  const titleKey = TITLES[location.pathname] || 'nav.dashboard'

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Topbar title={t(titleKey)} onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-5">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
