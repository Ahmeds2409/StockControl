import { calcDiscount } from '../../hooks/useSalesOrders'

export default function DiscountField({ items, discountType, discountValue, onChange }) {
  const { subtotal, discountAmount, grandTotal } = calcDiscount(items, discountType, discountValue)

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
      <p className="text-[11px] font-medium text-amber-800">Discount</p>
      <div className="flex items-center gap-2">
        {/* Type selector */}
        <div className="flex gap-1">
          {[
            { v: 'none',    l: 'None' },
            { v: 'percent', l: '%' },
            { v: 'fixed',   l: 'EGP' },
          ].map(opt => (
            <button
              key={opt.v}
              type="button"
              onClick={() => onChange('discount_type', opt.v)}
              className={`h-7 px-2.5 rounded-lg text-xs border transition-colors
                ${discountType === opt.v
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-amber-50'}`}>
              {opt.l}
            </button>
          ))}
        </div>

        {/* Value input */}
        {discountType !== 'none' && (
          <div className="flex items-center gap-1 flex-1">
            <input
              type="number"
              min="0"
              max={discountType === 'percent' ? '100' : undefined}
              step="0.01"
              value={discountValue}
              onChange={e => onChange('discount_value', e.target.value)}
              placeholder={discountType === 'percent' ? 'e.g. 10' : 'e.g. 500'}
              className="w-full h-7 border border-amber-300 rounded-lg px-2.5 text-xs
                         focus:outline-none focus:border-amber-500 bg-white"
            />
            <span className="text-xs text-amber-700 font-medium whitespace-nowrap">
              {discountType === 'percent' ? '%' : 'EGP'}
            </span>
          </div>
        )}
      </div>

      {/* Live preview */}
      <div className="flex items-center gap-4 text-[11px] pt-1 border-t border-amber-200">
        <span className="text-gray-600">
          Subtotal: <span className="font-medium text-gray-900">EGP {subtotal.toLocaleString()}</span>
        </span>
        {discountAmount > 0 && (
          <span className="text-amber-700">
            Discount: <span className="font-medium">— EGP {discountAmount.toLocaleString()}</span>
          </span>
        )}
        <span className="ml-auto text-green-700 font-medium">
          Total: EGP {grandTotal.toLocaleString()}
        </span>
      </div>
    </div>
  )
}
