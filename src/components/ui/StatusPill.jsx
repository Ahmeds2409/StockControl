const STYLES = {
  // Invoice statuses
  paid:         'bg-green-50  text-green-700',
  unpaid:       'bg-red-50    text-red-700',
  pending:      'bg-amber-50  text-amber-700',
  cancelled:    'bg-gray-100  text-gray-500',
  // Active states
  active:       'bg-green-50  text-green-700',
  inactive:     'bg-gray-100  text-gray-500',
  // Supplier / PO statuses
  under_review: 'bg-amber-50  text-amber-700',
  draft:        'bg-gray-100  text-gray-500',
  submitted:    'bg-blue-50   text-blue-700',
  delivered:    'bg-green-50  text-green-700',
  // Sales order statuses
  confirmed:    'bg-blue-50   text-blue-700',
  // Role badges
  admin:        'bg-purple-50 text-purple-700',
  manager:      'bg-blue-50   text-blue-700',
  regular:      'bg-green-50  text-green-700',
}

export default function StatusPill({ status }) {
  const cls = STYLES[status] || 'bg-gray-100 text-gray-600'
  const label = (status || '').replace(/_/g, ' ')
  return (
    <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full capitalize ${cls}`}>
      {label}
    </span>
  )
}
