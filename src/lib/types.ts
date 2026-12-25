export type TransactionKind = 'expense' | 'income' | 'transfer'

export type Account = {
  id: string
  name: string
  kind: 'bank' | 'ewallet' | 'cash'
  provider: string | null
}

export type Category = {
  id: string
  name: string
  kind: 'expense' | 'income'
  color: number | null
}

export type Transaction = {
  id: string
  account_id: string
  to_account_id: string | null
  category_id: string | null
  kind: TransactionKind
  amount: number
  fee: number
  occurred_at: string
  description: string
  source: 'manual' | 'email' | 'notification'
  status: 'confirmed' | 'review'
  review_reason: string | null
  duplicate_of: string | null
}

export type UnreadMessage = {
  id: string
  channel: 'email' | 'notification'
  sender: string
  subject: string
  body: string
  received_at: string
}

export type IngestToken = {
  id: string
  label: string
  created_at: string
  last_used_at: string | null
}
