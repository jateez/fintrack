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
  messages: UnreadMessage[]
  accounts: Account[]
  onOpen: (draft: Draft) => void
  onChange: (...changes: Change[]) => Promise<void>
}

export function Review({ transactions, messages, accounts, onOpen, onChange }: Props) {
  const { isBusy, error, run } = useAction()
  const change = (next: Change) => run(() => onChange(next))
  const isEmpty = transactions.length + messages.length === 0

  return (
    <>
      <h1 className="py-2 text-xl font-semibold">Needs review</h1>
      {error && <ErrorNote message={error} />}
      {isEmpty && <p className="card text-sm text-muted">Nothing to review.</p>}
      <fieldset disabled={isBusy} className="space-y-3">
        {transactions.map((transaction) => (
          <TransactionCard
            key={transaction.id}
            transaction={transaction}
            account={accounts.find(({ id }) => id === transaction.account_id)}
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
  onKeep: () => void
  onDelete: () => void
  onTransfer: () => void
  onEdit: () => void
}

function TransactionCard(props: TransactionCardProps) {
  const { transaction, account, onKeep, onDelete, onTransfer, onEdit } = props
  const isDuplicate = transaction.duplicate_of !== null

  return (
    <article className="card">
      <div className="flex justify-between gap-3">
        <h2 className="min-w-0 truncate font-semibold">{transaction.description}</h2>
        <span className="font-semibold">{formatRupiah(transaction.amount + transaction.fee)}</span>
      </div>
      <p className="text-sm text-muted">
        {account?.name} · {dayLabel(transaction.occurred_at)}, {timeLabel(transaction.occurred_at)}
        {transaction.fee > 0 && ` · includes ${formatRupiah(transaction.fee)} fee`}
      </p>
      <p className="mt-3">{transaction.review_reason}</p>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button type="button" className="button-primary" onClick={onKeep}>
          {isDuplicate ? 'Keep both' : 'It was spending'}
        </button>
        <button
          type="button"
          className="button-quiet"
          onClick={isDuplicate ? onDelete : onTransfer}
        >
          {isDuplicate ? 'Delete this one' : 'It was a transfer'}
        </button>
        <button type="button" className="min-h-12 px-3 text-accent" onClick={onEdit}>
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
      <h2 className="truncate font-semibold">{message.subject || message.sender || 'Message'}</h2>
      <p className="text-sm text-muted">
        {dayLabel(message.received_at)}, {timeLabel(message.received_at)} · could not be read
        automatically
      </p>
      <p className="mt-3 line-clamp-4 text-sm break-words">{message.body}</p>
      <div className="mt-3 flex gap-2 text-sm">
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
