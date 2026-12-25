export type ParsedTransaction = {
  provider: 'bca' | 'bri'
  kind: 'expense' | 'income' | 'transfer'
  amount: number
  fee: number
  occurredAt: string
  description: string
  reference: string | null
  /** Why a person has to check this transaction, or null when it is certain. */
  review: string | null
}
