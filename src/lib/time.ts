/** A calendar month in Jakarta time, written "2026-12". */
export type Month = string

const WIB = '+07:00'
// Creating a formatter is slow, so lists share these.
const LONG_MONTH = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const SHORT_MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
const DAY = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Jakarta',
})
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

/** Shifts a moment so its UTC parts read as Jakarta wall-clock time. */
function wallClock(moment: string | Date): Date {
  return new Date(new Date(moment).getTime() + WIB_OFFSET_MS)
}

export function monthOf(moment: string | Date): Month {
  return wallClock(moment).toISOString().slice(0, 7)
}

export function dayOf(moment: string | Date): number {
  return wallClock(moment).getUTCDate()
}

export function addMonths(month: Month, count: number): Month {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7)
}

export function daysIn(month: Month): number {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number, 0)).getUTCDate()
}

export function monthStart(month: Month): string {
  return `${month}-01T00:00:00${WIB}`
}

export function monthLabel(month: Month, style: 'long' | 'short' = 'long'): string {
  const formatter = style === 'long' ? LONG_MONTH : SHORT_MONTH
  return formatter.format(new Date(`${month}-01T00:00:00Z`))
}

export function dayLabel(moment: string): string {
  return DAY.format(new Date(moment))
}

export function timeLabel(moment: string): string {
  return wallClock(moment).toISOString().slice(11, 16)
}

export function toDateTimeInput(moment: string | Date): string {
  return wallClock(moment).toISOString().slice(0, 16)
}

export function fromDateTimeInput(value: string): string {
  return `${value.slice(0, 16)}:00${WIB}`
}
