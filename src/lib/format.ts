const rupiah = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })
const oneDecimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })
const noDecimals = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

export function formatRupiah(amount: number): string {
  return `Rp${rupiah.format(amount)}`
}

/** Short form for chart axes, using the Indonesian units: rb (thousand), jt (million). */
export function formatShort(amount: number): string {
  if (amount >= 1_000_000) return `${trimmed(amount / 1_000_000)} jt`
  if (amount >= 1_000) return `${trimmed(amount / 1_000)} rb`
  return String(Math.round(amount))
}

function trimmed(value: number): string {
  return (value < 10 ? oneDecimal : noDecimals).format(value)
}

export function formatPercent(share: number): string {
  if (share > 0 && share < 0.01) return '<1%'
  return `${Math.round(share * 100)}%`
}

/** Groups digits while typing: "50000" becomes "50.000". */
export function formatAmountInput(text: string): string {
  const [whole, ...decimals] = text.replace(/[^\d,]/g, '').split(',')
  const grouped = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+$)/g, '.')
  return decimals.length > 0 ? `${grouped},${decimals.join('').slice(0, 2)}` : grouped
}

export function readAmountInput(text: string): number {
  return Number(text.replace(/\./g, '').replace(',', '.'))
}
