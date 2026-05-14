import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout          from './components/layout/Layout'
import Login           from './pages/Login'
import Dashboard       from './pages/Dashboard'
import Inventory       from './pages/Inventory'
import Customers       from './pages/Customers'
import SalesOrders     from './pages/SalesOrders'
import SalesReturns    from './pages/SalesReturns'
import Suppliers       from './pages/Suppliers'
import PurchaseOrders  from './pages/PurchaseOrders'
import PurchaseReturns from './pages/PurchaseReturns'
import Cash            from './pages/Cash'
import Reports         from './pages/Reports'
import Settings        from './pages/Settings'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center text-sm text-gray-400">Loading…</div>
  )
  return user ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index                      element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard"           element={<Dashboard />} />
            <Route path="inventory"           element={<Inventory />} />
            <Route path="customers"           element={<Customers />} />
            <Route path="sales-orders"        element={<SalesOrders />} />
            <Route path="sales-returns"       element={<SalesReturns />} />
            <Route path="suppliers"           element={<Suppliers />} />
            <Route path="purchase-orders"     element={<PurchaseOrders />} />
            <Route path="purchase-returns"    element={<PurchaseReturns />} />
            <Route path="cash"                element={<Cash />} />
            <Route path="reports"             element={<Reports />} />
            <Route path="settings"            element={<Settings />} />
            <Route path="*"                   element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
