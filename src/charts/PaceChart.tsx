import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { formatRupiah, formatShort } from '../lib/format.ts'
import type { Pace } from '../lib/insights.ts'
import { axisTicks } from './scale.ts'

const WIDTH = 340
const HEIGHT = 180
const PLOT = { left: 44, right: 332, top: 10, bottom: 156 }

type Props = { pace: Pace; currentLabel: string; previousLabel: string }

export function PaceChart({ pace, currentLabel, previousLabel }: Props) {
  const { current, previous } = pace
  const dayCount = Math.max(current.length, previous.length)
  const lastDay = current.length
  const [pickedDay, setPickedDay] = useState<number | null>(null)
  const day = Math.min(pickedDay ?? lastDay, dayCount)

  const ticks = axisTicks(Math.max(...current, ...previous))
  const top = ticks.at(-1) || 1
  const x = (value: number) =>
    PLOT.left + ((value - 1) / (dayCount - 1)) * (PLOT.right - PLOT.left)
  const y = (value: number) => PLOT.bottom - (value / top) * (PLOT.bottom - PLOT.top)
  const path = (values: number[]) =>
    values.map((value, index) => `${index ? 'L' : 'M'}${x(index + 1)} ${y(value)}`).join('')

  function pick(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const position = ((event.clientX - bounds.left) / bounds.width) * WIDTH
    const ratio = (position - PLOT.left) / (PLOT.right - PLOT.left)
    setPickedDay(Math.min(dayCount, Math.max(1, Math.round(ratio * (dayCount - 1)) + 1)))
  }

  function step(event: KeyboardEvent) {
    const change = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!change) return
    event.preventDefault()
    setPickedDay(Math.min(dayCount, Math.max(1, day + change)))
  }

  const readout = [
    { label: currentLabel, value: current[day - 1], color: 'var(--series-1)' },
    { label: previousLabel, value: previous[day - 1], color: 'var(--axis)' },
  ]

  return (
    <div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-live="polite">
        <span className="text-muted">Day {day}</span>
        {readout.map(({ label, value, color }) => (
          <span key={label} className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded" style={{ background: color }} />
            <span className="font-semibold">{value === undefined ? '–' : formatRupiah(value)}</span>
            <span className="text-muted">{label}</span>
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mt-3 w-full touch-pan-y select-none"
        role="slider"
        aria-label="Spending so far by day. Use the arrow keys to change the day."
        aria-valuemin={1}
        aria-valuemax={dayCount}
        aria-valuenow={day}
        tabIndex={0}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') setPickedDay(null)
        }}
        onKeyDown={step}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PLOT.left}
              x2={PLOT.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === 0 ? 'var(--axis)' : 'var(--divider)'}
            />
            <text x={PLOT.left - 6} y={y(tick) + 3.5} textAnchor="end" className="fill-muted text-[10px] tabular-nums">
              {formatShort(tick)}
            </text>
          </g>
        ))}
        {[1, 10, 20, dayCount].map((label) => (
          <text key={label} x={x(label)} y={HEIGHT - 8} textAnchor="middle" className="fill-muted text-[10px]">
            {label}
          </text>
        ))}
        <line x1={x(day)} x2={x(day)} y1={PLOT.top} y2={PLOT.bottom} stroke="var(--axis)" />
        <path d={path(previous)} fill="none" stroke="var(--axis)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <path d={path(current)} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {readout.toReversed().map(({ label, value, color }) =>
          value === undefined ? null : (
            <circle key={label} cx={x(day)} cy={y(value)} r={4.5} fill={color} stroke="var(--card)" strokeWidth={2} />
          ),
        )}
      </svg>
    </div>
  )
}
