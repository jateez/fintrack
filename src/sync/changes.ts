import type { Account, Category, Transaction, UnreadMessage } from '../lib/types.ts'

/** Something the person did that the server still has to hear about. */
export type Change =
  | { type: 'saveTransaction'; transaction: Transaction }
  | { type: 'deleteTransaction'; id: string; deletedAt: string }
  | {
      type: 'settleMessage'
      id: string
      status: 'resolved' | 'dismissed'
      transactionId: string | null
    }
  | { type: 'addCategory'; category: Category }

export type LedgerData = {
  accounts: Account[]
  categories: Category[]
  messages: UnreadMessage[]
  /** Newest first. */
  transactions: Transaction[]
}

export type ServerTransaction = Transaction & { updated_at: string; deleted_at: string | null }

/** Position of the last transaction change received from the server. */
export type Cursor = { updatedAt: string; id: string }

export type Pulled = Pick<LedgerData, 'accounts' | 'categories' | 'messages'> & {
  transactions: ServerTransaction[]
  cursor: Cursor | null
  /** True when `transactions` is the complete list instead of recent changes. */
  isComplete: boolean
}

export function applyChange(data: LedgerData, change: Change): LedgerData {
  switch (change.type) {
    case 'saveTransaction':
      return {
        ...data,
        transactions: newestFirst([
          ...data.transactions.filter(({ id }) => id !== change.transaction.id),
          change.transaction,
        ]),
      }
    case 'deleteTransaction':
      return { ...data, transactions: data.transactions.filter(({ id }) => id !== change.id) }
    case 'settleMessage':
      return { ...data, messages: data.messages.filter(({ id }) => id !== change.id) }
    case 'addCategory':
      return {
        ...data,
        categories: byName([
          ...data.categories.filter(({ id }) => id !== change.category.id),
          change.category,
        ]),
      }
  }
}

/** Server data wins, except for changes the server has not received yet. */
export function mergePulled(data: LedgerData, pulled: Pulled, waiting: Change[]): LedgerData {
  const transactions = new Map(
    pulled.isComplete ? [] : data.transactions.map((transaction) => [transaction.id, transaction]),
  )
  for (const { updated_at: _, deleted_at, ...transaction } of pulled.transactions) {
    if (deleted_at) transactions.delete(transaction.id)
    else transactions.set(transaction.id, transaction)
  }

  const merged = {
    accounts: byName(pulled.accounts),
    categories: byName(pulled.categories),
    messages: pulled.messages,
    transactions: newestFirst([...transactions.values()]),
  }
  return waiting.reduce(applyChange, merged)
}

function newestFirst(transactions: Transaction[]): Transaction[] {
  return transactions
    .map((transaction) => ({ transaction, time: Date.parse(transaction.occurred_at) }))
    .sort((a, b) => b.time - a.time)
    .map(({ transaction }) => transaction)
}

function byName<T extends { name: string }>(items: T[]): T[] {
  return items.toSorted((a, b) => a.name.localeCompare(b.name))
}
