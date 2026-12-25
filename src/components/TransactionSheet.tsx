import { useEffect, useRef, useState, type MouseEvent, type SubmitEvent } from 'react'
import { useAction } from '../hooks/useAction.ts'
import { formatAmountInput, readAmountInput } from '../lib/format.ts'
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
  const [fee, setFee] = useState(
    draft.fee ? formatAmountInput(String(draft.fee).replace('.', ',')) : '',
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
    if (!accountId) return
    const transaction: Transaction = {
      id: draft.id ?? crypto.randomUUID(),
      kind,
      amount: readAmountInput(amount),
      fee: kind === 'income' ? 0 : fee ? readAmountInput(fee) : 0,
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

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    const element = dialog.current
    if (!element || event.target !== element) return
    const rect = element.getBoundingClientRect()
    const clickedOutside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    if (clickedOutside) onClose()
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={handleBackdropClick}
      aria-labelledby="sheet-title"
      className="m-auto h-fit max-h-[min(84dvh,calc(100dvh-3rem))] w-[calc(100%-2rem)] max-w-[26rem] overflow-y-auto rounded-2xl border-2 border-line bg-card p-0 text-ink shadow-brutal backdrop:bg-black/55"
    >
      <form onSubmit={submit} className="space-y-3 p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 id="sheet-title" className="text-base font-bold tracking-tight">
            {draft.id ? 'Edit transaction' : 'Add transaction'}
          </h2>
          <button
            type="button"
            className="min-h-9 px-2 text-sm font-semibold text-accent"
            onClick={onClose}
          >
            Cancel
          </button>
        </div>

        {draft.messageText && (
          <p className="max-h-24 overflow-y-auto rounded-lg border border-line/20 bg-tag p-2.5 text-xs break-words whitespace-pre-line text-muted">
            {draft.messageText}
          </p>
        )}

        <fieldset className="grid grid-cols-3 gap-1 rounded-xl border-2 border-line bg-tag p-1">
          <legend className="sr-only">Type</legend>
          {KINDS.map(({ value, label }) => (
            <label
              key={value}
              className="grid min-h-9 cursor-pointer place-items-center rounded-lg border-2 border-transparent text-sm font-medium transition has-checked:border-line has-checked:bg-accent has-checked:font-bold has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-accent"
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

        <div className={kind === 'income' ? '' : 'grid grid-cols-[1fr_7rem] gap-2.5'}>
          <label className="block text-xs font-semibold text-muted">
            Amount (Rp)
            <input
              className="field mt-1 min-h-10! text-lg font-bold tabular-nums"
              inputMode="decimal"
              autoComplete="off"
              required
              pattern=".*[1-9].*"
              title="Enter an amount above zero"
              placeholder="0"
              value={amount}
              onChange={(event) => setAmount(formatAmountInput(event.target.value))}
            />
          </label>
          {kind !== 'income' && (
            <label className="block text-xs font-semibold text-muted">
              Fee (Rp)
              <input
                className="field mt-1 min-h-10! text-base font-medium tabular-nums"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={fee}
                onChange={(event) => setFee(formatAmountInput(event.target.value))}
              />
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block min-w-0 text-xs font-semibold text-muted">
            {kind === 'income' ? 'Received in' : 'Paid from'}
            <select
              className="field mt-1 min-h-10!"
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
            <label className="block min-w-0 text-xs font-semibold text-muted">
              Moved to
              <select
                className="field mt-1 min-h-10!"
                value={toAccountId}
                onChange={(event) => setToAccountId(event.target.value)}
              >
                <option value="">Another account</option>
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
            <label className="block min-w-0 text-xs font-semibold text-muted">
              Category
              <select
                className="field mt-1 min-h-10!"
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
        </div>

        <label className="block text-xs font-semibold text-muted">
          Description
          <input
            className="field mt-1 min-h-10!"
            maxLength={200}
            placeholder="Merchant or note"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        <label className="block text-xs font-semibold text-muted">
          Date &amp; time (WIB)
          <input
            type="datetime-local"
            className="field mt-1 min-h-10!"
            required
            value={occurredAt}
            onChange={(event) => setOccurredAt(event.target.value)}
          />
        </label>

        {error && <ErrorNote message={error} />}

        <div className="flex gap-2 pt-1">
          {draft.id && (
            <button
              type="button"
              className={`button-quiet text-bad ${isConfirmingDelete ? 'border-bad' : ''}`}
              disabled={isBusy}
              onClick={() => remove(draft.id!)}
            >
              {isConfirmingDelete ? 'Confirm delete?' : 'Delete'}
            </button>
          )}
          <button
            type="submit"
            className="button-primary flex-1"
            disabled={isBusy || accounts.length === 0}
          >
            {isBusy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
