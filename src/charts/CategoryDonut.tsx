import { useState } from 'react'
import { formatPercent, formatRupiah } from '../lib/format.ts'
import { donutSlices, type CategorySpending } from '../lib/insights.ts'
import { seriesColor } from './colors.ts'

const SIZE = 200
const RADIUS = 80
const THICKNESS = 26
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const GAP = 2

export function CategoryDonut({ spending }: { spending: CategorySpending[] }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const slices = donutSlices(spending)
  const namedKeys = new Set(slices.map((slice) => slice.key))
  const sliceKeyOf = (key: string) => (namedKeys.has(key) ? key : 'rest')
  const total = slices.reduce((sum, slice) => sum + slice.amount, 0)
  const selected = slices.find((slice) => slice.key === selectedKey)
  const toggle = (key: string) => setSelectedKey((current) => (current === key ? null : key))

  const arcs = slices.map((slice, index) => ({
    slice,
    start: slices.slice(0, index).reduce((sum, earlier) => sum + earlier.share, 0) * CIRCUMFERENCE,
    length: slice.share * CIRCUMFERENCE,
  }))

  return (
    <div>
      <div className="relative mx-auto w-52">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90" aria-hidden="true">
          {arcs.map(({ slice, start, length }) => (
            <circle
              key={slice.key}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={seriesColor(slice.color)}
              strokeWidth={THICKNESS}
              strokeDasharray={`${Math.max(length - (arcs.length > 1 ? GAP : 0), 1)} ${CIRCUMFERENCE}`}
              strokeDashoffset={-start}
              opacity={selected && selected.key !== slice.key ? 0.3 : 1}
              className="cursor-pointer transition-opacity"
              onClick={() => toggle(slice.key)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-9 text-center">
          <span className="truncate text-sm leading-tight font-bold tabular-nums sm:text-base">
            {formatRupiah(selected?.amount ?? total)}
          </span>
          <span className="mt-0.5 truncate text-xs text-muted">
            {selected ? `${selected.name} · ${formatPercent(selected.share)}` : 'Total'}
          </span>
        </div>
      </div>

      <ul className="mt-4">
        {spending.map((group) => {
          const sliceKey = sliceKeyOf(group.key)
          const color = slices.find((slice) => slice.key === sliceKey)?.color ?? null
          return (
            <li key={group.key}>
              <button
                type="button"
                onClick={() => toggle(sliceKey)}
                aria-pressed={selectedKey === sliceKey}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left text-sm aria-pressed:font-semibold"
              >
                <span
                  className="size-3 shrink-0 rounded-xs border border-line/30"
                  style={{ background: seriesColor(color) }}
                />
                <span className="min-w-0 flex-1 truncate">{group.name}</span>
                <span className="tabular-nums">{formatRupiah(group.amount)}</span>
                <span className="w-9 text-right text-muted tabular-nums">
                  {formatPercent(group.share)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
