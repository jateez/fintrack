import { useMemo, type ReactNode } from 'react'
import { CategoryDonut } from '../charts/CategoryDonut.tsx'
import { MerchantBars } from '../charts/MerchantBars.tsx'
import { MonthlyTrend } from '../charts/MonthlyTrend.tsx'
import { PaceChart } from '../charts/PaceChart.tsx'
import { MonthPicker } from '../components/MonthPicker.tsx'
import { formatRupiah } from '../lib/format.ts'
import {
  comparePace,
  inMonth,
  monthlySpending,
  spendingByCategory,
  topMerchants,
  totalSpending,
} from '../lib/insights.ts'
import { addMonths, monthLabel, monthOf, type Month } from '../lib/time.ts'
import type { Category, Transaction } from '../lib/types.ts'

const TREND_MONTHS = 6

type Props = {
  transactions: Transaction[]
  categories: Category[]
  now: Date
  month: Month
  onMonthChange: (month: Month) => void
  reviewCount: number
  onReview: () => void
}

export function Overview(props: Props) {
  const { transactions, categories, now, month, onMonthChange, reviewCount, onReview } = props
  const insights = useMemo(
    () => summarize(transactions, categories, month, now),
    [transactions, categories, month, now],
  )
  const previousMonth = addMonths(month, -1)
  const previousLabel = monthLabel(previousMonth, 'short')
  const isInProgress = month === monthOf(now)

  return (
    <>
      <MonthPicker month={month} now={now} onChange={onMonthChange} />
      {reviewCount > 0 && <ReviewLink count={reviewCount} onOpen={onReview} />}

      <div className="mt-3 space-y-3.5">
        <section className="card">
          <p className="text-xs font-bold tracking-wider text-muted uppercase">Total spent</p>
          <p className="mt-1 text-[clamp(2rem,11vw,2.75rem)] leading-tight font-bold tracking-tight tabular-nums">
            {formatRupiah(insights.total)}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <PaceNote
              change={insights.pace.change}
              comparison={isInProgress ? `same days in ${previousLabel}` : previousLabel}
            />
            {insights.income > 0 && (
              <span className="rounded-md border border-line/30 bg-tag px-2 py-0.5 text-xs font-semibold text-good tabular-nums">
                +{formatRupiah(insights.income)} in
              </span>
            )}
          </div>
        </section>

        {insights.total > 0 ? (
          <>
            <Card title="Where it went">
              <CategoryDonut key={month} spending={insights.categories} />
            </Card>
            <Card title="Monthly pace">
              <PaceChart
                key={month}
                pace={insights.pace}
                currentLabel={monthLabel(month, 'short')}
                previousLabel={previousLabel}
              />
            </Card>
          </>
        ) : (
          <p className="card text-sm text-muted">
            No spending in {monthLabel(month)} yet. Tap <strong>+</strong> to add a transaction.
          </p>
        )}

        <Card title="Last 6 months">
          <MonthlyTrend months={insights.trend} selected={month} onSelect={onMonthChange} />
        </Card>

        {insights.merchants.length > 0 && (
          <Card title="Top merchants">
            <MerchantBars merchants={insights.merchants} />
          </Card>
        )}
      </div>
    </>
  )
}

function summarize(transactions: Transaction[], categories: Category[], month: Month, now: Date) {
  const monthly = inMonth(transactions, month)
  const thisMonth = monthOf(now)
  // The trend window stays put while browsing recent months, so its bars do not jump.
  const trendEnd = month <= addMonths(thisMonth, -TREND_MONTHS) ? month : thisMonth

  return {
    total: totalSpending(monthly),
    income: monthly
      .filter(({ kind }) => kind === 'income')
      .reduce((total, { amount }) => total + amount, 0),
    categories: spendingByCategory(monthly, categories),
    pace: comparePace(transactions, month, now),
    trend: monthlySpending(transactions, trendEnd, TREND_MONTHS),
    merchants: topMerchants(monthly),
  }
}

function ReviewLink({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card mt-3 flex w-full items-center justify-between text-left text-sm transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none"
    >
      <span className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border-2 border-line bg-accent text-xs font-bold text-on-accent">
          {count}
        </span>
        <span>
          <strong className="font-bold">
            {count} {count === 1 ? 'item' : 'items'} to review
          </strong>
          <span className="block text-xs text-muted">Tap to confirm before adding to totals</span>
        </span>
      </span>
      <span aria-hidden="true" className="text-xl font-bold text-muted">
        ›
      </span>
    </button>
  )
}

function PaceNote({ change, comparison }: { change: number | null; comparison: string }) {
  if (change === null) return null
  const percent = Math.round(Math.abs(change) * 100)
  if (percent === 0) return <p className="text-sm text-muted">On pace with {comparison}</p>
  return (
    <p className="text-sm">
      <span className={`font-bold ${change > 0 ? 'text-bad' : 'text-good'}`}>
        {change > 0 ? '↑' : '↓'} {percent}% {change > 0 ? 'more' : 'less'}
      </span>{' '}
      <span className="text-muted">than {comparison}</span>
    </p>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-4 text-xs font-bold tracking-wider text-muted uppercase">{title}</h2>
      {children}
    </section>
  )
}
