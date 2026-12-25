import { useMemo, useState } from 'react'
import { ErrorNote } from '../components/ErrorNote.tsx'
import type { Draft } from '../components/TransactionSheet.tsx'
import { useAction } from '../hooks/useAction.ts'
import { formatRupiah } from '../lib/format.ts'
import { draftFromMessage, walletAccount } from '../lib/review.ts'
import { dayLabel, timeLabel } from '../lib/time.ts'
import type { Account, Transaction, UnreadMessage } from '../lib/types.ts'
import type { Change } from '../sync/changes.ts'

type Props = {
  transactions: Transaction[]
  confirmedTransactions: Transaction[]
  messages: UnreadMessage[]
  accounts: Account[]
  onOpen: (draft: Draft) => void
  onChange: (...changes: Change[]) => Promise<void>
}

export function Review({
  transactions,
  confirmedTransactions,
  messages,
  accounts,
  onOpen,
  onChange,
}: Props) {
  const { isBusy, error, run } = useAction()
  const change = (next: Change) => run(() => onChange(next))
  const isEmpty = transactions.length + messages.length === 0

  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  )
  const confirmedById = useMemo(
    () => new Map(confirmedTransactions.map((transaction) => [transaction.id, transaction])),
    [confirmedTransactions],
  )

  return (
    <>
      <h1 className="py-2 text-xl font-bold tracking-tight">Needs review</h1>
      {error && <ErrorNote message={error} />}
      {isEmpty && <p className="card text-sm text-muted">All caught up — nothing to review.</p>}
      <fieldset disabled={isBusy} className="space-y-3.5">
        {transactions.map((transaction) => (
          <TransactionCard
            key={transaction.id}
            transaction={transaction}
            account={accountById.get(transaction.account_id)}
            original={
              transaction.duplicate_of ? confirmedById.get(transaction.duplicate_of) : undefined
            }
            originalAccount={
              transaction.duplicate_of
                ? accountById.get(confirmedById.get(transaction.duplicate_of)?.account_id ?? '')
                : undefined
            }
            onKeep={() => change({ type: 'saveTransaction', transaction: confirmed(transaction) })}
            onDelete={() =>
              change({
                type: 'deleteTransaction',
                id: transaction.id,
                deletedAt: new Date().toISOString(),
              })
            }
            onTransfer={() =>
              onOpen({
                ...transaction,
                kind: 'transfer',
                to_account_id: walletAccount(transaction.description, accounts)?.id ?? null,
              })
            }
            onEdit={() => onOpen(transaction)}
          />
        ))}
        {messages.map((message) => (
          <MessageCard
            key={message.id}
            message={message}
            onAdd={() => onOpen(draftFromMessage(message, accounts))}
            onDismiss={() =>
              change({
                type: 'settleMessage',
                id: message.id,
                status: 'dismissed',
                transactionId: null,
              })
            }
          />
        ))}
      </fieldset>
    </>
  )
}

function confirmed(transaction: Transaction): Transaction {
  return { ...transaction, status: 'confirmed', review_reason: null, duplicate_of: null }
}

type TransactionCardProps = {
  transaction: Transaction
  account: Account | undefined
  original: Transaction | undefined
  originalAccount: Account | undefined
  onKeep: () => void
  onDelete: () => void
  onTransfer: () => void
  onEdit: () => void
}

function TransactionCard(props: TransactionCardProps) {
  const { transaction, account, original, originalAccount, onKeep, onDelete, onTransfer, onEdit } =
    props
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const isDuplicate = transaction.duplicate_of !== null

  const handleSecondary = () => {
    if (!isDuplicate) return onTransfer()
    if (!confirmingDelete) return setConfirmingDelete(true)
    onDelete()
  }

  return (
    <article className="card">
      <div className="flex justify-between gap-3">
        <h2 className="min-w-0 truncate font-bold">{transaction.description}</h2>
        <span className="shrink-0 font-bold tabular-nums">
          {formatRupiah(transaction.amount + transaction.fee)}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-muted">
        {account?.name} · {dayLabel(transaction.occurred_at)}, {timeLabel(transaction.occurred_at)}
        {transaction.fee > 0 && ` · includes ${formatRupiah(transaction.fee)} fee`}
      </p>
      {transaction.review_reason && (
        <p className="mt-3 text-sm">{transaction.review_reason}</p>
      )}
      {original && (
        <div className="mt-2.5 rounded-lg border border-line/30 bg-tag p-2.5 text-xs text-muted">
          <span className="font-semibold text-ink">Already recorded:</span>{' '}
          {original.description || 'Transaction'} · {formatRupiah(original.amount + original.fee)} (
          {originalAccount?.name ?? 'Account'}, {timeLabel(original.occurred_at)})
        </div>
      )}
      <div className="mt-3.5 flex flex-wrap gap-2 text-sm">
        <button type="button" className="button-primary" onClick={onKeep}>
          {isDuplicate ? 'Keep both' : 'Mark as spending'}
        </button>
        <button
          type="button"
          className={`button-quiet ${confirmingDelete ? 'border-bad text-bad' : ''}`}
          onClick={handleSecondary}
        >
          {isDuplicate
            ? confirmingDelete
              ? 'Confirm remove?'
              : 'Remove duplicate'
            : 'Mark as transfer'}
        </button>
        <button type="button" className="min-h-11 px-3 font-semibold text-accent" onClick={onEdit}>
          Edit
        </button>
      </div>
    </article>
  )
}

type MessageCardProps = { message: UnreadMessage; onAdd: () => void; onDismiss: () => void }

function MessageCard({ message, onAdd, onDismiss }: MessageCardProps) {
  return (
    <article className="card">
      <h2 className="truncate font-bold">{message.subject || message.sender || 'Message'}</h2>
      <p className="mt-0.5 text-xs text-muted">
        {dayLabel(message.received_at)}, {timeLabel(message.received_at)} · Couldn&apos;t parse
        automatically
      </p>
      <p className="mt-3 line-clamp-4 rounded-lg border border-line/20 bg-tag p-2.5 text-sm break-words">
        {message.body}
      </p>
      <div className="mt-3.5 flex gap-2 text-sm">
        <button type="button" className="button-primary" onClick={onAdd}>
          Add transaction
        </button>
        <button type="button" className="button-quiet" onClick={onDismiss}>
          Not a payment
        </button>
      </div>
    </article>
  )
}
