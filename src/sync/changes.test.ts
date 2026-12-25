import { describe, expect, test } from 'bun:test'
import type { Transaction } from '../lib/types.ts'
import { applyChange, mergePulled, type LedgerData, type Pulled } from './changes.ts'

function transaction(id: string, values: Partial<Transaction> = {}): Transaction {
  return {
    id,
    account_id: 'bri',
    to_account_id: null,
    category_id: null,
    kind: 'expense',
    amount: 10_000,
    fee: 0,
    occurred_at: '2026-12-10T05:00:00+00:00',
    description: id,
    source: 'manual',
    status: 'confirmed',
    review_reason: null,
    duplicate_of: null,
    ...values,
  }
}

function fromServer(value: Transaction, deleted_at: string | null = null) {
  return { ...value, updated_at: '2026-12-10T06:00:00+00:00', deleted_at }
}

function ledger(...transactions: Transaction[]): LedgerData {
  return { accounts: [], categories: [], messages: [], transactions }
}

function pulled(values: Partial<Pulled>): Pulled {
  return {
    accounts: [], categories: [], messages: [], transactions: [],
    cursor: null, isComplete: false, ...values,
  }
}

const ids = (data: LedgerData) => data.transactions.map(({ id }) => id)

describe('changes made on this device', () => {
  test('saving adds or replaces a transaction, newest first across time zones', () => {
    const data = ledger(transaction('noon'))
    const later = transaction('later', { occurred_at: '2026-12-10T12:30:00+07:00' })
    const added = applyChange(data, { type: 'saveTransaction', transaction: later })
    expect(ids(added)).toEqual(['later', 'noon'])

    const edited = applyChange(added, {
      type: 'saveTransaction', transaction: { ...later, amount: 99 },
    })
    expect(edited.transactions).toHaveLength(2)
    expect(edited.transactions[0].amount).toBe(99)
  })

  test('deleting removes only that transaction', () => {
    const data = ledger(transaction('a'), transaction('b'))
    expect(ids(applyChange(data, { type: 'deleteTransaction', id: 'a', deletedAt: '' }))).toEqual(['b'])
  })
})

describe('merging server data', () => {
  test('recent changes update, add and delete without touching the rest', () => {
    const merged = mergePulled(
      ledger(transaction('kept'), transaction('edited'), transaction('deleted')),
      pulled({
        transactions: [
          fromServer(transaction('edited', { amount: 5 })),
          fromServer(transaction('new')),
          fromServer(transaction('deleted'), '2026-12-11T00:00:00Z'),
        ],
      }),
      [],
    )
    expect(ids(merged).toSorted()).toEqual(['edited', 'kept', 'new'])
    expect(merged.transactions.find(({ id }) => id === 'edited')).toEqual(
      transaction('edited', { amount: 5 }),
    )
  })

  test('a complete list drops transactions the server does not have', () => {
    const merged = mergePulled(
      ledger(transaction('rejected')),
      pulled({ isComplete: true, transactions: [fromServer(transaction('real'))] }),
      [],
    )
    expect(ids(merged)).toEqual(['real'])
  })

  test('changes still waiting to upload are never overwritten', () => {
    const edited = transaction('edited', { amount: 777 })
    const merged = mergePulled(
      ledger(edited),
      pulled({
        isComplete: true,
        transactions: [
          fromServer(transaction('edited', { amount: 1 })),
          fromServer(transaction('deleted-here')),
        ],
      }),
      [
        { type: 'saveTransaction', transaction: edited },
        { type: 'deleteTransaction', id: 'deleted-here', deletedAt: '' },
      ],
    )
    expect(merged.transactions).toEqual([edited])
  })
})
