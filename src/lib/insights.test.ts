import { describe, expect, test } from 'bun:test'
import { formatAmountInput, formatShort, readAmountInput } from './format.ts'
import {
  comparePace,
  donutSlices,
  monthlySpending,
  spendingByCategory,
  topMerchants,
  totalSpending,
} from './insights.ts'
import { addMonths, dayOf, daysIn, fromDateTimeInput, monthOf, toDateTimeInput } from './time.ts'
import type { Category, Transaction } from './types.ts'

const food: Category = { id: 'food', name: 'Food', kind: 'expense', color: 1 }

function transaction(values: Partial<Transaction>): Transaction {
  return {
    id: crypto.randomUUID(),
    account_id: 'bri',
    to_account_id: null,
    category_id: null,
    kind: 'expense',
    amount: 10_000,
    fee: 0,
    occurred_at: '2026-12-10T12:00:00+07:00',
    description: '',
    source: 'manual',
    status: 'confirmed',
    review_reason: null,
    duplicate_of: null,
    ...values,
  }
}

describe('spending', () => {
  test('transfers and income do not count, but fees do', () => {
    const transactions = [
      transaction({ kind: 'transfer', amount: 3_400_000, fee: 2_500 }),
      transaction({ kind: 'income', amount: 9_000_000 }),
      transaction({ amount: 242_000, fee: 250 }),
    ]
    expect(totalSpending(transactions)).toBe(244_750)
  })

  test('groups by category, largest first', () => {
    const transactions = [
      transaction({ amount: 25_000 }),
      transaction({ amount: 50_000, category_id: 'food' }),
      transaction({ amount: 25_000, category_id: 'food' }),
    ]
    expect(spendingByCategory(transactions, [food])).toEqual([
      { key: 'food', name: 'Food', color: 1, amount: 75_000, share: 0.75 },
      { key: 'none', name: 'Uncategorized', color: null, amount: 25_000, share: 0.25 },
    ])
  })

  test('the donut folds small categories together without losing money', () => {
    const spending = [1, 2, 3, 4, 5, 6, 7].map((color) => ({
      key: String(color), name: String(color), color, amount: 80 - color * 10, share: 0.1,
    }))
    const slices = donutSlices(spending)
    expect(slices.map((slice) => slice.key)).toEqual(['1', '2', '3', '4', '5', 'rest'])
    expect(slices.at(-1)?.amount).toBe(30)
  })

  test('groups merchants regardless of letter case', () => {
    const transactions = [
      transaction({ description: 'KOPI', amount: 20_000 }),
      transaction({ description: 'Kopi', amount: 30_000 }),
      transaction({ kind: 'transfer', description: 'General Savings', amount: 900_000 }),
    ]
    expect(topMerchants(transactions)).toEqual([{ name: 'KOPI', amount: 50_000, count: 2 }])
  })
})

describe('pace', () => {
  const transactions = [
    transaction({ occurred_at: '2026-11-05T09:00:00+07:00', amount: 100_000 }),
    transaction({ occurred_at: '2026-11-28T09:00:00+07:00', amount: 900_000 }),
    transaction({ occurred_at: '2026-12-02T09:00:00+07:00', amount: 150_000 }),
  ]

  test('a month in progress is compared with the same days of the previous month', () => {
    const pace = comparePace(transactions, '2026-12', new Date('2026-12-10T12:00:00+07:00'))
    expect(pace.current).toHaveLength(10)
    expect(pace.current.at(-1)).toBe(150_000)
    expect(pace.previous.at(-1)).toBe(1_000_000)
    expect(pace.change).toBe(0.5)
  })

  test('monthly spending includes empty months', () => {
    expect(monthlySpending(transactions, '2026-12', 3)).toEqual([
      { month: '2026-10', spent: 0 },
      { month: '2026-11', spent: 1_000_000 },
      { month: '2026-12', spent: 150_000 },
    ])
  })

  test('there is no percentage without earlier spending', () => {
    const pace = comparePace(transactions, '2026-11', new Date('2026-12-10T12:00:00+07:00'))
    expect(pace.change).toBeNull()
  })
})

describe('Jakarta time', () => {
  test('early morning belongs to the local day, not the UTC day', () => {
    const newYear = '2026-12-31T17:30:00Z'
    expect(monthOf(newYear)).toBe('2027-01')
    expect(dayOf(newYear)).toBe(1)
  })

  test('months roll over the year and know their length', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(daysIn('2028-02')).toBe(29)
  })

  test('date inputs round-trip', () => {
    expect(fromDateTimeInput(toDateTimeInput('2026-12-25T03:13:00Z'))).toBe(
      '2026-12-25T10:13:00+07:00',
    )
  })
})

test('amount inputs are grouped and read back', () => {
  expect(formatAmountInput('0050000')).toBe('50.000')
  expect(formatAmountInput('1500,755')).toBe('1.500,75')
  expect(readAmountInput('1.500,75')).toBe(1_500.75)
  expect(formatShort(3_400_000)).toBe('3,4 jt')
  expect(formatShort(242_000)).toBe('242 rb')
})
