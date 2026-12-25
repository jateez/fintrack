import { extractFields, parseAmount, parseDate } from './fields.ts'
import type { ParsedTransaction } from './types.ts'

const LABELS = [
  'Status',
  'Transaction Date',
  'Beneficiary Pocket',
  'Beneficiary Pocket Account No.',
  'Source of Fund',
  'Amount',
  'Transaction Type',
  'Reference No.',
] as const

export function isBca(text: string): boolean {
  return /through myBCA|PT Bank Central Asia/i.test(text)
}

export function parseBca(text: string): ParsedTransaction | null {
  const fields = extractFields(text, LABELS, ':')
  const amount = parseAmount(fields.get('Amount'))
  const occurredAt = parseDate(fields.get('Transaction Date'))
  const type = fields.get('Transaction Type')
  if (!amount || !occurredAt || !type) return null
  const status = fields.get('Status') ?? ''
  if (
    !/\bsuccessful\b|\bberhasil\b/i.test(status) ||
    /\bunsuccessful\b|\bfailed\b|\bgagal\b/i.test(status)
  ) {
    return null
  }

  const base = {
    provider: 'bca' as const,
    amount,
    fee: 0,
    occurredAt,
    reference: fields.get('Reference No.')?.split(' ')[0] || null,
  }

  if (type === 'Pocket Transaction') {
    return {
      ...base,
      kind: 'transfer',
      description: fields.get('Beneficiary Pocket') || 'BCA pocket',
      review: null,
    }
  }

  return {
    ...base,
    kind: 'expense',
    description: type,
    review: 'New type of BCA transaction: check the details',
  }
}
