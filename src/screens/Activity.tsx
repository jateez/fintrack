import { useMemo } from 'react'
import { seriesColor } from '../charts/colors.ts'
import { MonthPicker } from '../components/MonthPicker.tsx'
import type { Draft } from '../components/TransactionSheet.tsx'
import { formatRupiah } from '../lib/format.ts'
import { inMonth, totalSpending } from '../lib/insights.ts'
import { dayLabel, monthLabel, timeLabel, type Month } from '../lib/time.ts'
import type { Account, Category, Transaction } from '../lib/types.ts'

type Props = {
  transactions: Transaction[]
  accounts: Account[]
  categories: Category[]
  now: Date
  month: Month
  onMonthChange: (month: Month) => void
  onOpen: (draft: Draft) => void
}

export function Activity(props: Props) {
  const { transactions, accounts, categories, now, month, onMonthChange, onOpen } = props
  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts],
  )
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )
  const days = useMemo(() => {
    const monthly = inMonth(transactions, month)
    return [...Map.groupBy(monthly, ({ occurred_at }) => dayLabel(occurred_at))]
  }, [transactions, month])

  return (
    <>
      <MonthPicker month={month} now={now} onChange={onMonthChange} />
      {days.length === 0 && (
        <p className="card mt-3 text-sm text-muted">No transactions in {monthLabel(month)} yet.</p>
      )}
      {days.map(([day, entries]) => (
        <section
          key={day}
          className="mt-4 [contain-intrinsic-size:auto_300px] [content-visibility:auto]"
        >
          <div className="flex justify-between px-1 pb-1.5 text-xs font-bold tracking-wide text-muted uppercase">
            <h2>{day}</h2>
            <span className="tabular-nums">{formatRupiah(totalSpending(entries))}</span>
          </div>
          <ul className="card divide-y divide-divider py-0">
            {entries.map((transaction) => (
              <li key={transaction.id}>
                <Row
                  transaction={transaction}
                  accountById={accountById}
                  categoryById={categoryById}
                  onOpen={onOpen}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

type RowProps = {
  transaction: Transaction
  accountById: Map<string, string>
  categoryById: Map<string, Category>
  onOpen: (draft: Draft) => void
}

function Row({ transaction, accountById, categoryById, onOpen }: RowProps) {
  const accountName = accountById.get(transaction.account_id)
  const destination = transaction.to_account_id
    ? accountById.get(transaction.to_account_id)
    : undefined
  const category = transaction.category_id ? categoryById.get(transaction.category_id) : undefined
  const isTransfer = transaction.kind === 'transfer'
  const label = isTransfer ? 'Transfer' : (category?.name ?? 'Uncategorized')

  return (
    <button
      type="button"
      onClick={() => onOpen(transaction)}
      className="flex min-h-16 w-full items-center gap-3 py-3 text-left transition hover:opacity-80"
    >
      <span
        className="size-3 shrink-0 rounded-xs border border-line/40"
        style={{ background: seriesColor(category?.color ?? null) }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{transaction.description || label}</span>
        <span className="block truncate text-xs text-muted">
          {timeLabel(transaction.occurred_at)} · {accountName}
          {destination ? ` → ${destination}` : ` · ${label}`}
          {isTransfer && transaction.fee > 0 && ` · +${formatRupiah(transaction.fee)} fee`}
        </span>
      </span>
      <span
        className={`font-semibold tabular-nums ${{ expense: '', income: 'text-good', transfer: 'text-muted' }[transaction.kind]}`}
      >
        {transaction.kind === 'income' && '+'}
        {formatRupiah(transaction.amount + (isTransfer ? 0 : transaction.fee))}
      </span>
    </button>
  )
}
