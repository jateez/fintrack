import { extractFields, parseAmount, parseDate } from './fields.ts'
import type { ParsedTransaction } from './types.ts'

const LABELS = [
  'Total Transaksi',
  'Tujuan',
  'Nomor Referensi',
  'Tanggal Transaksi',
  'Rekening Sumber Dana',
  'Nama Sumber Dana',
  'Jenis Transaksi',
  'Keterangan',
  'Nama Merchant',
  'Lokasi Merchant',
  'Nama Penerbit',
  'Catatan',
  'Nominal',
  'Biaya Admin',
  'INFORMASI:',
] as const

const WALLETS = /\b(shopee(?:pay)?|gopay|gojek|ovo|dana|linkaja|tokopedia)\b/i

export function isBri(text: string): boolean {
  return /BRImo|Bank Rakyat Indonesia/i.test(text)
}

export function parseBri(text: string): ParsedTransaction | null {
  const fields = extractFields(text, LABELS)
  const amount = parseAmount(fields.get('Nominal'))
  const fee = parseAmount(fields.get('Biaya Admin')) ?? 0
  const occurredAt = parseDate(fields.get('Tanggal Transaksi'))
  const type = fields.get('Jenis Transaksi')
  if (!amount || !occurredAt || !type) return null
  const total = parseAmount(fields.get('Total Transaksi'))
  if (total === null || Math.round(total * 100) !== Math.round((amount + fee) * 100)) return null

  const destination = readDestination(fields.get('Tujuan') ?? '')
  const isQris = type === 'QRIS Bayar'

  return {
    provider: 'bri',
    kind: 'expense',
    amount,
    fee,
    occurredAt,
    description: (isQris && fields.get('Nama Merchant')) || destination || type,
    reference: fields.get('Nomor Referensi')?.split(' ')[0] || null,
    review: isQris ? null : reviewReason(type, destination),
  }
}

// The block mixes image placeholders, account numbers and the actual name.
function readDestination(value: string): string {
  const wallet = WALLETS.exec(value)
  if (wallet) return wallet[1]
  return value
    .split(' ')
    .filter((word) => !/^\d{4,}$|\$|\.(?:png|jpe?g|webp)$/i.test(word) && !/^\d[\d*-]+\d$/.test(word))
    .join(' ')
}

function reviewReason(type: string, destination: string): string {
  if (WALLETS.test(destination)) return `Was this a purchase or a ${destination} top-up?`
  return `${type}: was this spending, or a transfer to yourself?`
}
