import { addMonths, monthLabel, monthOf, type Month } from '../lib/time.ts'

type Props = { month: Month; now: Date; onChange: (month: Month) => void }

export function MonthPicker({ month, now, onChange }: Props) {
  const isLatest = month >= monthOf(now)
  const arrow = 'grid size-11 place-items-center rounded-full text-xl disabled:opacity-30'

  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        className={arrow}
        aria-label="Previous month"
        onClick={() => onChange(addMonths(month, -1))}
      >
        ‹
      </button>
      <h1 className="font-semibold">{monthLabel(month)}</h1>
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
