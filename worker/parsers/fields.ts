const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', mei: '05', may: '05', jun: '06', jul: '07',
  agu: '08', aug: '08', sep: '09', okt: '10', oct: '10', nov: '11', des: '12', dec: '12',
}

const ZONE_OFFSETS: Record<string, string> = { WIB: '+07:00', WITA: '+08:00', WIT: '+09:00' }

// Gmail's plain-text body wraps bold text in asterisks and breaks table rows unpredictably.
export function normalizeText(body: string): string {
  return body.replace(/\*/g, '').replace(/\s+/g, ' ').trim()
}

export function extractFields(
  text: string,
  labels: readonly string[],
  separator = '',
): Map<string, string> {
  const found = labels
    .map((label) => ({ label, match: findLabel(text, label, separator) }))
    .flatMap(({ label, match }) => (match ? [{ label, ...match }] : []))
    .sort((a, b) => a.start - b.start)

  return new Map(
    found.map(({ label, end }, index) => [label, text.slice(end, found[index + 1]?.start).trim()]),
  )
}

function findLabel(text: string, label: string, separator: string) {
  const pattern = new RegExp(`(?<!\\S)${RegExp.escape(label)}\\s*${separator}(?!\\S)`)
  const match = pattern.exec(text)
  if (!match) return null
  return { start: match.index, end: match.index + match[0].length }
}

// Accepts both "Rp50.000,00", "IDR 50,000.00", and single-digit decimals like "IDR 50,000.5".
export function parseAmount(value: string | undefined): number | null {
  const match = /^(?:Rp|IDR)?\.?\s*(\d[\d.,]*)/i.exec(value ?? '')
  if (!match) return null

  const digits = match[1].replace(/[.,]+$/, '')
  const decimal = /[.,](\d{1,2})$/.exec(digits)
  const whole = decimal ? digits.slice(0, -decimal[0].length) : digits
  return Number(`${whole.replace(/[.,]/g, '')}.${decimal?.[1] ?? '0'}`)
}

/** The first rupiah amount mentioned anywhere in a message. */
export function findAmount(text: string): number | null {
  return parseAmount(/(?:Rp|IDR)\.?\s*\d[\d.,]*/i.exec(text)?.[0])
}

export function parseDate(value: string | undefined): string | null {
  const match =
    /(\d{1,2}) (\p{L}{3})\p{L}* (\d{4}),? (\d{2}):(\d{2})(?::(\d{2}))?(?: (WIB|WITA|WIT)\b)?/u.exec(
      value ?? '',
    )
  if (!match) return null

  const [, day, monthName, year, hour, minute, second = '00', zone = 'WIB'] = match
  const month = MONTHS[monthName.toLowerCase()]
  if (!month) return null
  const y = Number(year)
  const m = Number(month)
  const d = Number(day)
  const hh = Number(hour)
  const mm = Number(minute)
  const ss = Number(second)
  if (hh > 23 || mm > 59 || ss > 59) return null
  const check = new Date(Date.UTC(y, m - 1, d))
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return null
  }
  return `${year}-${month}-${day.padStart(2, '0')}T${hour}:${minute}:${second}${ZONE_OFFSETS[zone]}`
}
