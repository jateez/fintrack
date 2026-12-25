import { formatRupiah } from '../lib/format.ts'
import type { MerchantSpending } from '../lib/insights.ts'

export function MerchantBars({ merchants }: { merchants: MerchantSpending[] }) {
  const max = merchants[0].amount

  return (
    <ul className="space-y-4">
      {merchants.map(({ name, amount, count }) => (
        <li key={name} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className="min-w-0 truncate">{name}</span>
            <span className="tabular-nums">{formatRupiah(amount)}</span>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <div className="flex-1">
              <div
                className="h-2 rounded-r bg-[var(--series-1)]"
                style={{ width: `${Math.max((amount / max) * 100, 1)}%` }}
              />
            </div>
            <span className="text-xs text-muted">
              {count} {count === 1 ? 'payment' : 'payments'}
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}
