import { useState, type SubmitEvent } from 'react'
import { seriesColor } from '../charts/colors.ts'
import { ErrorNote } from '../components/ErrorNote.tsx'
import { useAction } from '../hooks/useAction.ts'
import { useLoad } from '../hooks/useLoad.ts'
import { auth } from '../lib/supabase.ts'
import { dayLabel, timeLabel } from '../lib/time.ts'
import { createToken, deleteToken, loadTokens } from '../lib/tokens.ts'
import type { Category } from '../lib/types.ts'
import type { Change } from '../sync/changes.ts'
import type { LedgerStore } from '../sync/ledger-store.ts'
import { LocalDatabase } from '../sync/local-database.ts'

const COLOR_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8]

type CategoriesProps = {
  categories: Category[]
  onChange: (...changes: Change[]) => Promise<void>
}

type Props = CategoriesProps & { store: LedgerStore; userId: string }

export function Settings({ store, userId, categories, onChange }: Props) {
  return (
    <div className="space-y-3">
      <h1 className="py-2 text-xl font-semibold">Settings</h1>
      <Connections />
      <Categories categories={categories} onChange={onChange} />
      <SignOut store={store} userId={userId} />
    </div>
  )
}

function SignOut({ store, userId }: Pick<Props, 'store' | 'userId'>) {
  const { isBusy, error, run } = useAction()

  const signOut = () =>
    run(async () => {
      await store.sync()
      if (store.getSnapshot().waitingCount > 0) {
        throw new Error('Some changes have not uploaded yet. Connect to the internet first.')
      }
      store.close()
      await LocalDatabase.delete(userId)
      const { error: failure } = await auth.signOut({ scope: 'local' })
      if (failure) throw failure
    })

  return (
    <div>
      {error && <ErrorNote message={error} />}
      <button type="button" className="button-quiet w-full" disabled={isBusy} onClick={signOut}>
        Sign out
      </button>
      <p className="mt-2 text-center text-sm text-muted">
        This also removes the saved copy from this device.
      </p>
    </div>
  )
}

function Connections() {
  const [version, setVersion] = useState(0)
  const tokens = useLoad(`tokens:${version}`, loadTokens)
  const { isBusy, error, run } = useAction()
  const [created, setCreated] = useState<{ label: string; token: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const refresh = () => setVersion((current) => current + 1)

  const connect = (label: string) =>
    run(async () => {
      setCopied(false)
      setCreated({ label, token: await createToken(label) })
      refresh()
    })

  const disconnect = (id: string) =>
    run(async () => {
      await deleteToken(id)
      refresh()
    })

  return (
    <section className="card">
      <h2 className="font-semibold">Automatic capture</h2>
      <p className="mt-1 text-sm text-muted">
        Each source needs its own token. Disconnect it here if you ever lose one.
      </p>
      {(error ?? tokens.error) && <ErrorNote message={(error ?? tokens.error)!} />}

      <ul className="mt-2 divide-y divide-line">
        {tokens.data?.map(({ id, label, last_used_at }) => (
          <li key={id} className="flex min-h-16 items-center justify-between gap-3">
            <span>
              {label}
              <span className="block text-sm text-muted">
                {last_used_at
                  ? `Last message ${dayLabel(last_used_at)}, ${timeLabel(last_used_at)}`
                  : 'Nothing received yet'}
              </span>
            </span>
            <button
              type="button"
              className="min-h-11 px-2 text-sm text-bad"
              disabled={isBusy}
              onClick={() => disconnect(id)}
            >
              Disconnect
            </button>
          </li>
        ))}
      </ul>

      {created && (
        <div className="mt-3 rounded-xl bg-page p-3 text-sm">
          <p className="font-semibold">{created.label} token</p>
          <p className="text-muted">Copy it now. It will not be shown again.</p>
          <code className="mt-2 block break-all select-all">{created.token}</code>
          <div className="mt-1 flex items-center gap-4">
            <button
              type="button"
              className="min-h-11 text-accent"
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(created.token)
                  setCopied(true)
                })
              }
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              className="min-h-11 text-muted"
              onClick={() => {
                setCreated(null)
                setCopied(false)
              }}
            >
              Hide
            </button>
          </div>
        </div>
      )}

      <p className="mt-4 text-sm">Connect a source</p>
      <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
        {['Gmail', 'iPhone', 'Android'].map((label) => (
          <button
            key={label}
            type="button"
            aria-label={`Connect ${label}`}
            className="button-quiet"
            disabled={isBusy}
            onClick={() => connect(label)}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

function Categories({ categories, onChange }: CategoriesProps) {
  const { isBusy, error, run } = useAction()
  const [name, setName] = useState('')
  const expenses = categories.filter(({ kind }) => kind === 'expense')

  function submit(event: SubmitEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    const usedColors = new Set(expenses.map(({ color }) => color))
    const color = COLOR_SLOTS.find((slot) => !usedColors.has(slot)) ?? null
    return run(async () => {
      if (expenses.some((category) => category.name.toLowerCase() === trimmed.toLowerCase())) {
        throw new Error(`You already have a category called ${trimmed}.`)
      }
      await onChange({
        type: 'addCategory',
        category: { id: crypto.randomUUID(), name: trimmed, kind: 'expense', color },
      })
      setName('')
    })
  }

  return (
    <section className="card">
      <h2 className="font-semibold">Spending categories</h2>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {expenses.map((category) => (
          <li key={category.id} className="flex items-center gap-2">
            <span
              className="size-3 rounded-sm"
              style={{ background: seriesColor(category.color) }}
            />
            {category.name}
          </li>
        ))}
      </ul>
      {error && <ErrorNote message={error} />}
      <form onSubmit={submit} className="mt-4 flex gap-2">
        <input
          className="field"
          aria-label="New category name"
          placeholder="New category"
          required
          maxLength={60}
          pattern=".*\S.*"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="button-quiet" disabled={isBusy}>
          Add
        </button>
      </form>
    </section>
  )
}
