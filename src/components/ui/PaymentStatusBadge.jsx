/**
 * Shared payment status badge — Paid / Partial / Unpaid
 * Used in: SalesOrders, PurchaseOrders, Cash, CustomerLedger
 */
export default function PaymentStatusBadge({ status }) {
  const s = status || 'unpaid'
  if (s === 'paid')
    return (
      <span className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full
                       bg-green-50 text-green-700 whitespace-nowrap">
        ✓ Paid
      </span>
    )
  if (s === 'partial')
    return (
      <span className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full
                       bg-amber-50 text-amber-700 whitespace-nowrap">
        ◑ Partial
      </span>
    )
  return (
    <span className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full
                     bg-red-50 text-red-700 whitespace-nowrap">
      ✕ Unpaid
    </span>
  )
}
