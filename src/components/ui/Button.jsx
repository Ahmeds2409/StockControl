export default function Button({
  children, onClick, type = 'button',
  variant = 'default', size = 'md',
  disabled = false, className = '',
}) {
  const base = 'inline-flex items-center gap-1.5 font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

  const variants = {
    default:  'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50',
    primary:  'bg-primary text-white border border-primary hover:bg-primary-dk',
    danger:   'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100',
    ghost:    'text-gray-500 hover:text-gray-900 hover:bg-gray-100 border border-transparent',
  }

  const sizes = {
    sm: 'h-6 px-2 text-[10px]',
    md: 'h-7 px-3 text-xs',
    lg: 'h-9 px-4 text-sm',
  }

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  )
}
