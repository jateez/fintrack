import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { useAction } from '../hooks/useAction.ts'
import { formatAmountInput, formatRupiah, readAmountInput } from '../lib/format.ts'
import { fromDateTimeInput, toDateTimeInput } from '../lib/time.ts'
import type { Account, Category, Transaction, TransactionKind } from '../lib/types.ts'
import type { Change } from '../sync/changes.ts'
import { ErrorNote } from './ErrorNote.tsx'

/** An `id` edits that transaction; a `messageId` settles the message it came from. */
export type Draft = Partial<Transaction> & { messageId?: string; messageText?: string }

type Props = {
  draft: Draft
  accounts: Account[]
  categories: Category[]
  onChange: (...changes: Change[]) => Promise<void>
  onClose: () => void
}

const KINDS: { value: TransactionKind; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
]

export function TransactionSheet({ draft, accounts, categories, onChange, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { isBusy, error, run } = useAction()
  const [kind, setKind] = useState<TransactionKind>(draft.kind ?? 'expense')
  const [amount, setAmount] = useState(
    draft.amount ? formatAmountInput(String(draft.amount).replace('.', ',')) : '',
  )
  const [accountId, setAccountId] = useState(draft.account_id ?? accounts[0]?.id ?? '')
  const [toAccountId, setToAccountId] = useState(draft.to_account_id ?? '')
  const [categoryId, setCategoryId] = useState(draft.category_id ?? '')
  const [description, setDescription] = useState(draft.description ?? '')
  const [occurredAt, setOccurredAt] = useState(() =>
    toDateTimeInput(draft.occurred_at ?? new Date()),
  )
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  function submit(event: SubmitEvent) {
    event.preventDefault()
    const transaction: Transaction = {
      id: draft.id ?? crypto.randomUUID(),
      kind,
      amount: readAmountInput(amount),
      fee: draft.fee ?? 0,
      account_id: accountId,
      to_account_id: kind === 'transfer' ? toAccountId || null : null,
      category_id: kind === 'transfer' ? null : categoryId || null,
      description: description.trim(),
      occurred_at: fromDateTimeInput(occurredAt),
      source: draft.source ?? 'manual',
      status: 'confirmed',
      review_reason: null,
      duplicate_of: null,
    }
    const changes: Change[] = [{ type: 'saveTransaction', transaction }]
    if (draft.messageId) {
      changes.push({
        type: 'settleMessage',
        id: draft.messageId,
        status: 'resolved',
        transactionId: transaction.id,
      })
    }
    return run(async () => {
      await onChange(...changes)
      onClose()
    })
  }

  function remove(id: string) {
    if (!isConfirmingDelete) return setIsConfirmingDelete(true)
    return run(async () => {
      await onChange({ type: 'deleteTransaction', id, deletedAt: new Date().toISOString() })
      onClose()
    })
  }

  function changeKind(next: TransactionKind) {
    setKind(next)
    setCategoryId('')
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="sheet-title"
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-ink backdrop:bg-black/50"
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="sheet-title" className="text-lg font-semibold">
            {draft.id ? 'Edit transaction' : 'Add transaction'}
          </h2>
          <button type="button" className="min-h-11 px-2 text-accent" onClick={onClose}>
            Cancel
          </button>
        </div>

        {draft.messageText && (
          <p className="max-h-32 overflow-y-auto rounded-xl bg-page p-3 text-sm break-words whitespace-pre-line text-muted">
            {draft.messageText}
          </p>
        )}

        <fieldset className="grid grid-cols-3 gap-1 rounded-xl bg-page p-1">
          <legend className="sr-only">Type</legend>
          {KINDS.map(({ value, label }) => (
            <label
              key={value}
              className="grid min-h-11 cursor-pointer place-items-center rounded-lg text-sm has-checked:bg-card has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="kind"
                className="sr-only"
                checked={kind === value}
                onChange={() => changeKind(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>

        <label className="block text-sm">
          Amount (Rp)
          <input
            className="field mt-1 text-2xl font-semibold"
            inputMode="decimal"
            autoComplete="off"
            required
            pattern=".*[1-9].*"
            title="Enter an amount above zero"
            placeholder="0"
            value={amount}
            onChange={(event) => setAmount(formatAmountInput(event.target.value))}
          />
          {!!draft.fee && (
            <span className="mt-1 block text-muted">Plus a {formatRupiah(draft.fee)} fee</span>
          )}
        </label>

        <label className="block text-sm">
          {kind === 'income' ? 'Received in' : 'Paid from'}
          <select
            className="field mt-1"
            required
            value={accountId}
            onChange={(event) => {
              const nextAccountId = event.target.value
              setAccountId(nextAccountId)
              if (toAccountId === nextAccountId) setToAccountId('')
            }}
          >
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </label>

        {kind === 'transfer' ? (
          <label className="block text-sm">
            Moved to
            <select
              className="field mt-1"
              value={toAccountId}
              onChange={(event) => setToAccountId(event.target.value)}
            >
              <option value="">Savings or another account</option>
              {accounts
                .filter((account) => account.id !== accountId)
                .map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
            </select>
          </label>
        ) : (
          <label className="block text-sm">
            Category
            <select
              className="field mt-1"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">Uncategorized</option>
              {categories
                .filter((category) => category.kind === kind)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </select>
          </label>
        )}

        <label className="block text-sm">
          Description
          <input
            className="field mt-1"
            maxLength={200}
            placeholder="Merchant or note"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        <label className="block text-sm">
          Date and time (WIB)
          <input
            type="datetime-local"
            className="field mt-1"
            required
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
          />
        </label>

        {error && <ErrorNote message={error} />}

        <div className="flex gap-2">
          {draft.id && (
            <button
              type="button"
              className="button-quiet text-bad"
              disabled={isBusy}
              onClick={() => remove(draft.id!)}
            >
              {isConfirmingDelete ? 'Delete for good?' : 'Delete'}
            </button>
          )}
          <button type="submit" className="button-primary flex-1" disabled={isBusy}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  )
}
