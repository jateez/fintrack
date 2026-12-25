import { useState, type SubmitEvent } from 'react'
import { seriesColor } from '../charts/colors.ts'
import { ErrorNote } from '../components/ErrorNote.tsx'
import { useAction } from '../hooks/useAction.ts'
import { useLoad } from '../hooks/useLoad.ts'
import { useOnline } from '../hooks/useOnline.ts'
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
    <div className="space-y-3.5">
      <h1 className="py-2 text-xl font-bold tracking-tight">Settings</h1>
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
    <div className="pt-1">
      {error && <ErrorNote message={error} />}
      <button type="button" className="button-quiet w-full" disabled={isBusy} onClick={signOut}>
        {isBusy ? 'Signing out…' : 'Sign out'}
      </button>
      <p className="mt-2 text-center text-xs text-muted">
        Clears the local offline copy from this device.
      </p>
    </div>
  )
}

function Connections() {
  const isOnline = useOnline()
  const [version, setVersion] = useState(0)
  const tokens = useLoad(`tokens:${version}:${isOnline}`, loadTokens)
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
      <h2 className="text-xs font-bold tracking-wider text-muted uppercase">Automatic capture</h2>
      <p className="mt-1.5 text-sm text-muted">
        Each source uses its own token. Revoke any source below if a token is ever exposed.
      </p>
      {!isOnline ? (
        <p className="mt-3 rounded-lg border border-line/30 bg-tag p-3 text-sm text-muted">
          Connect to the internet to manage capture tokens.
        </p>
      ) : (
        <>
          {(error ?? tokens.error) && <ErrorNote message={(error ?? tokens.error)!} />}

          <ul className="mt-2 divide-y divide-divider">
            {tokens.data?.map(({ id, label, last_used_at }) => (
              <li key={id} className="flex min-h-14 items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-medium">{label}</span>
                  <span className="block text-xs text-muted">
                    {last_used_at
                      ? `Last message ${dayLabel(last_used_at)}, ${timeLabel(last_used_at)}`
                      : 'No messages received yet'}
                  </span>
                </span>
                <button
                  type="button"
                  className="min-h-10 px-2 text-sm font-semibold text-bad"
                  disabled={isBusy}
                  onClick={() => disconnect(id)}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>

          {created && (
            <div className="mt-3 rounded-lg border-2 border-line bg-tag p-3 text-sm shadow-brutal-sm">
              <p className="font-bold">{created.label} token</p>
              <p className="text-xs text-muted">Copy it now — it won&apos;t be shown again.</p>
              <code className="mt-2 block break-all rounded border border-line/20 bg-card p-2 font-mono text-xs select-all">
                {created.token}
              </code>
              <div className="mt-2 flex items-center gap-4">
                <button
                  type="button"
                  className="min-h-10 font-semibold text-accent"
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
                  className="min-h-10 text-muted"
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

          <p className="mt-4 text-xs font-bold tracking-wide text-muted uppercase">
            Connect a source
          </p>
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
        </>
      )}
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
      <h2 className="text-xs font-bold tracking-wider text-muted uppercase">Spending categories</h2>
      <ul className="mt-3 flex flex-wrap gap-2 text-xs">
        {expenses.map((category) => (
          <li
            key={category.id}
            className="inline-flex items-center gap-1.5 rounded-md border border-line/30 bg-tag px-2 py-1 font-medium"
          >
            <span
              className="size-2.5 rounded-xs border border-line/30"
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
