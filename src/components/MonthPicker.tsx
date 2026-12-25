import { addMonths, monthLabel, monthOf, type Month } from '../lib/time.ts'

type Props = { month: Month; now: Date; onChange: (month: Month) => void }

export function MonthPicker({ month, now, onChange }: Props) {
  const isLatest = month >= monthOf(now)
  const arrow =
    'grid size-10 place-items-center rounded-lg border-2 border-line bg-card text-lg font-bold shadow-brutal-sm transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none disabled:pointer-events-none disabled:opacity-35 disabled:shadow-none'

  return (
    <div className="flex items-center justify-between py-1">
      <button
        type="button"
        className={arrow}
        aria-label="Previous month"
        onClick={() => onChange(addMonths(month, -1))}
      >
        ‹
      </button>
      <h1 className="text-base font-bold tracking-tight">{monthLabel(month)}</h1>
      <button
        type="button"
        className={arrow}
        aria-label="Next month"
        disabled={isLatest}
        onClick={() => onChange(addMonths(month, 1))}
      >
        ›
      </button>
    </div>
  )
}
