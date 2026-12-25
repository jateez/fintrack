import { formatRupiah, formatShort } from '../lib/format.ts'
import type { MonthlySpending } from '../lib/insights.ts'
import { monthLabel, type Month } from '../lib/time.ts'

type Props = {
  months: MonthlySpending[]
  selected: Month
  onSelect: (month: Month) => void
}

export function MonthlyTrend({ months, selected, onSelect }: Props) {
  const max = Math.max(...months.map(({ spent }) => spent), 1)

  return (
    <div className="flex gap-1">
      {months.map(({ month, spent }) => {
        const isSelected = month === selected
        return (
          <button
            key={month}
            type="button"
            onClick={() => onSelect(month)}
            aria-pressed={isSelected}
            aria-label={`${monthLabel(month)}: ${formatRupiah(spent)}`}
            title={formatRupiah(spent)}
            className="flex min-w-0 flex-1 flex-col items-center text-xs text-muted aria-pressed:font-semibold aria-pressed:text-ink"
          >
            <span className="flex h-32 w-full flex-col items-center justify-end border-b border-[var(--axis)]">
              <span className="mb-1 whitespace-nowrap">{formatShort(spent)}</span>
              <span
                className="w-6 rounded-t"
                style={{
                  height: `${(spent / max) * 80}%`,
                  background: isSelected ? 'var(--series-1)' : 'var(--axis)',
                }}
              />
            </span>
            <span className="py-2">{monthLabel(month, 'short')}</span>
          </button>
        )
      })}
    </div>
  )
}
