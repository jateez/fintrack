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
  const days = useMemo(() => {
    const monthly = inMonth(transactions, month)
    return [...Map.groupBy(monthly, ({ occurred_at }) => dayLabel(occurred_at))]
  }, [transactions, month])

  return (
    <>
      <MonthPicker month={month} now={now} onChange={onMonthChange} />
      {days.length === 0 && (
        <p className="card mt-2 text-sm text-muted">Nothing recorded for {monthLabel(month)}.</p>
      )}
      {days.map(([day, entries]) => (
        <section
          key={day}
          className="mt-4 [contain-intrinsic-size:auto_300px] [content-visibility:auto]"
        >
          <div className="flex justify-between px-1 pb-1 text-sm text-muted">
            <h2>{day}</h2>
            <span className="tabular-nums">{formatRupiah(totalSpending(entries))}</span>
          </div>
          <ul className="card divide-y divide-line py-0">
            {entries.map((transaction) => (
              <li key={transaction.id}>
                <Row
                  transaction={transaction}
                  accounts={accounts}
                  categories={categories}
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

type RowProps = Pick<Props, 'accounts' | 'categories' | 'onOpen'> & { transaction: Transaction }

function Row({ transaction, accounts, categories, onOpen }: RowProps) {
  const nameOf = (id: string | null) => accounts.find((account) => account.id === id)?.name
  const category = categories.find(({ id }) => id === transaction.category_id)
  const isTransfer = transaction.kind === 'transfer'
  const destination = nameOf(transaction.to_account_id)
  const label = isTransfer ? 'Transfer' : (category?.name ?? 'Uncategorized')

  return (
    <button
      type="button"
      onClick={() => onOpen(transaction)}
      className="flex min-h-16 w-full items-center gap-3 py-3 text-left"
    >
      <span
        className="size-3 shrink-0 rounded-sm"
        style={{ background: seriesColor(category?.color ?? null) }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{transaction.description || label}</span>
        <span className="block truncate text-sm text-muted">
          {timeLabel(transaction.occurred_at)} · {nameOf(transaction.account_id)}
          {destination ? ` → ${destination}` : ` · ${label}`}
        </span>
      </span>
      <span
        className={`tabular-nums ${{ expense: '', income: 'text-good', transfer: 'text-muted' }[transaction.kind]}`}
      >
        {transaction.kind === 'income' && '+'}
        {formatRupiah(transaction.amount + (isTransfer ? 0 : transaction.fee))}
      </span>
    </button>
  )
}
