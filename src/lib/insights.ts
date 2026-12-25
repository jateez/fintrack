import { addMonths, dayOf, daysIn, monthOf, monthStart, type Month } from './time.ts'
import type { Category, Transaction } from './types.ts'

const MAX_NAMED_SLICES = 5

export type CategorySpending = {
  key: string
  name: string
  color: number | null
  amount: number
  share: number
}

/** Moving money between accounts is not spending, but the fee for it is. */
export function spendingOf(transaction: Transaction): number {
  return transaction.fee + (transaction.kind === 'expense' ? transaction.amount : 0)
}

export function totalSpending(transactions: Transaction[]): number {
  return transactions.reduce((total, transaction) => total + spendingOf(transaction), 0)
}

export function inMonth(transactions: Transaction[], month: Month): Transaction[] {
  const start = Date.parse(monthStart(month))
  const end = Date.parse(monthStart(addMonths(month, 1)))
  return transactions.filter(({ occurred_at }) => {
    const time = Date.parse(occurred_at)
    return time >= start && time < end
  })
}

export type MonthlySpending = { month: Month; spent: number }

/** Spending for `count` months in a row, ending with `last`. */
export function monthlySpending(
  transactions: Transaction[],
  last: Month,
  count: number,
): MonthlySpending[] {
  return Array.from({ length: count }, (_, index) => {
    const month = addMonths(last, index + 1 - count)
    return { month, spent: totalSpending(inMonth(transactions, month)) }
  })
}

export function spendingByCategory(
  transactions: Transaction[],
  categories: Category[],
): CategorySpending[] {
  const categoryById = new Map(categories.map((category) => [category.id, category]))
  const groups = new Map<string, CategorySpending>()

  for (const transaction of transactions) {
    const amount = spendingOf(transaction)
    if (amount === 0) continue
    const label = labelFor(transaction, categoryById)
    const group = groups.get(label.key) ?? { ...label, amount: 0, share: 0 }
    group.amount += amount
    groups.set(label.key, group)
  }

  const total = totalSpending(transactions)
  return [...groups.values()]
    .map((group) => ({ ...group, share: group.amount / total }))
    .sort((a, b) => b.amount - a.amount)
}

function labelFor(transaction: Transaction, categoryById: Map<string, Category>) {
  if (transaction.kind !== 'expense') return { key: 'fees', name: 'Transfer fees', color: null }
  const category = transaction.category_id ? categoryById.get(transaction.category_id) : undefined
  if (!category) return { key: 'none', name: 'Uncategorized', color: null }
  return { key: category.id, name: category.name, color: category.color }
}

/** Keeps the donut readable: the largest colored categories, then one gray remainder. */
export function donutSlices(spending: CategorySpending[]): CategorySpending[] {
  const named = spending.filter((group) => group.color !== null).slice(0, MAX_NAMED_SLICES)
  const rest = spending.filter((group) => !named.includes(group))
  if (rest.length === 0) return named
  if (rest.length === 1) return [...named, { ...rest[0], color: null }]

  return [
    ...named,
    {
      key: 'rest',
      name: 'Everything else',
      color: null,
      amount: rest.reduce((total, group) => total + group.amount, 0),
      share: rest.reduce((total, group) => total + group.share, 0),
    },
  ]
}

/** Running total at the end of each day, stopping at `lastDay`. */
export function runningTotal(
  transactions: Transaction[],
  month: Month,
  lastDay = daysIn(month),
): number[] {
  const perDay = new Array<number>(lastDay).fill(0)
  for (const transaction of inMonth(transactions, month)) {
    const index = dayOf(transaction.occurred_at) - 1
    if (index < lastDay) perDay[index] += spendingOf(transaction)
  }

  let total = 0
  return perDay.map((amount) => (total += amount))
}

export type Pace = { current: number[]; previous: number[]; change: number | null }

/** Compares a month in progress with the same number of days of the month before. */
export function comparePace(transactions: Transaction[], month: Month, now: Date): Pace {
  const lastDay = month === monthOf(now) ? dayOf(now) : daysIn(month)
  const current = runningTotal(transactions, month, lastDay)
  const previous = runningTotal(transactions, addMonths(month, -1))
  const previousSoFar = previous[Math.min(lastDay, previous.length) - 1]
  const change = previousSoFar > 0 ? (current[lastDay - 1] - previousSoFar) / previousSoFar : null
  return { current, previous, change }
}

export type MerchantSpending = { name: string; amount: number; count: number }

export function topMerchants(transactions: Transaction[], limit = 5): MerchantSpending[] {
  const merchants = new Map<string, MerchantSpending>()
  for (const transaction of transactions) {
    if (transaction.kind !== 'expense' || !transaction.description) continue
    const key = transaction.description.toLowerCase()
    const merchant = merchants.get(key) ?? { name: transaction.description, amount: 0, count: 0 }
    merchant.amount += spendingOf(transaction)
    merchant.count += 1
    merchants.set(key, merchant)
  }
  return [...merchants.values()].sort((a, b) => b.amount - a.amount).slice(0, limit)
}
