import { isBca, parseBca } from './bca.ts'
import { isBri, parseBri } from './bri.ts'
import { normalizeText } from './fields.ts'
import type { ParsedTransaction } from './types.ts'

export type ParseResult =
  | { outcome: 'parsed'; transaction: ParsedTransaction }
  | { outcome: 'unparsed' }
  | { outcome: 'ignored' }

const HAS_AMOUNT = /(?:Rp|IDR)\.?\s*\d/i
const MENTIONS_PAYMENT =
  /transaksi|transaction|transfer|pembayaran|payment|top[ -]?up|bayar|paid|qris|pembelian|belanja|debit|kirim|tagihan|potong|purchase|charged/i
const SECURITY_FOOTER =
  /(?:jangan\s+(?:pernah\s+)?(?:bagikan|berikan|beritahukan)|never\s+share|do\s+not\s+share)[^.\n]{0,120}(?:\bOTP\b|kode verifikasi|verification code)[^.\n]{0,120}/gi
const HAS_ONE_TIME_CODE =
  /(?:\bOTP\b|kode verifikasi|verification code).{0,60}\b\d{4,8}\b|\b\d{4,8}\b.{0,60}(?:\bOTP\b|kode verifikasi|verification code)/i
const FAILED =
  /\bStatus\s*:?\s*(?:[\w-]+\s){0,4}?(?:failed|unsuccessful|gagal)\b|\b(?:transaksi|pembayaran|payment|transaction)\b.{0,60}\b(?:gagal|dibatalkan|failed|unsuccessful|declined)\b/i

export function parseMessage(body: string): ParseResult {
  const text = normalizeText(body)
  const transaction = parseTransaction(text)
  if (transaction) return { outcome: 'parsed', transaction }
  if (!HAS_AMOUNT.test(text) || !MENTIONS_PAYMENT.test(text)) return { outcome: 'ignored' }
  const withoutSecurityFooter = text.replace(SECURITY_FOOTER, ' ')
  if (HAS_ONE_TIME_CODE.test(withoutSecurityFooter) || FAILED.test(text)) {
    return { outcome: 'ignored' }
  }
  return { outcome: 'unparsed' }
}

function parseTransaction(text: string): ParsedTransaction | null {
  if (isBca(text)) return parseBca(text)
  if (isBri(text)) return parseBri(text)
  return null
}
