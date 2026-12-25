import { useEffect, useMemo, useState } from 'react'
import { ErrorNote } from './components/ErrorNote.tsx'
import { SyncNote } from './components/SyncNote.tsx'
import { TabBar, type Tab } from './components/TabBar.tsx'
import { TransactionSheet, type Draft } from './components/TransactionSheet.tsx'
import { useLedgerStore, useSnapshot } from './hooks/useLedger.ts'
import { useNow } from './hooks/useNow.ts'
import { auth, rememberedUser, watchUser } from './lib/supabase.ts'
import { monthOf } from './lib/time.ts'
import { Activity } from './screens/Activity.tsx'
import { Overview } from './screens/Overview.tsx'
import { Review } from './screens/Review.tsx'
import { Settings } from './screens/Settings.tsx'
import { SignIn } from './screens/SignIn.tsx'
import type { Change } from './sync/changes.ts'
import type { LedgerStore } from './sync/ledger-store.ts'
import { LocalDatabase } from './sync/local-database.ts'

export default function App() {
  const [userId, setUserId] = useState(rememberedUser)
  useEffect(() => watchUser(setUserId), [])

  if (!userId) return <SignIn />
  return <SavedLedger key={userId} userId={userId} />
}

function SavedLedger({ userId }: { userId: string }) {
  const { store, error } = useLedgerStore(userId)
  if (store) return <Ledger store={store} userId={userId} />
  return <main className="mx-auto max-w-lg p-4">{error && <ErrorNote message={error} />}</main>
}

function Ledger({ store, userId }: { store: LedgerStore; userId: string }) {
  const { accounts, categories, messages, transactions, ...sync } = useSnapshot(store)
  const now = useNow()
  const [tab, setTab] = useState<Tab>('overview')
  const [month, setMonth] = useState(() => monthOf(now))
  const [draft, setDraft] = useState<Draft | null>(null)

  const { confirmed, unclear } = useMemo(
    () => ({
      confirmed: transactions.filter(({ status }) => status === 'confirmed'),
      unclear: transactions.filter(({ status }) => status === 'review'),
    }),
    [transactions],
  )
  const reviewCount = unclear.length + messages.length
  const onChange = (...changes: Change[]) => store.change(...changes)
  const addTransaction = () => setDraft({ account_id: confirmed[0]?.account_id })

  if (!sync.lastSyncedAt) {
    const signOut = async () => {
      store.close()
      await LocalDatabase.delete(userId).catch(() => {})
      await auth.signOut({ scope: 'local' })
    }

    return (
      <main className="mx-auto grid min-h-dvh max-w-lg content-center p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="card space-y-4">
          <div>
            <h1 className="text-lg font-bold">Syncing your ledger</h1>
            <p className="mt-1 text-sm text-muted">
              The first sync needs an internet connection. After that, Fintrack works offline.
            </p>
          </div>
          <SyncNote {...sync} />
          <div className="flex gap-2">
            <button type="button" className="button-primary flex-1" onClick={() => void store.sync()}>
              Retry sync
            </button>
            <button type="button" className="button-quiet" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </div>
      </main>
    )
  }

  const monthProps = { month, now, onMonthChange: setMonth }

  return (
    <>
      <main className="mx-auto max-w-lg px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
        <SyncNote {...sync} />
        {tab === 'overview' && (
          <Overview
            {...monthProps}
            transactions={confirmed}
            categories={categories}
            reviewCount={reviewCount}
            onReview={() => setTab('review')}
          />
        )}
        {tab === 'activity' && (
          <Activity
            {...monthProps}
            transactions={confirmed}
            accounts={accounts}
            categories={categories}
            onOpen={setDraft}
          />
        )}
        {tab === 'review' && (
          <Review
            transactions={unclear}
            confirmedTransactions={confirmed}
            messages={messages}
            accounts={accounts}
            onOpen={setDraft}
            onChange={onChange}
          />
        )}
        {tab === 'settings' && (
          <Settings store={store} userId={userId} categories={categories} onChange={onChange} />
        )}
      </main>
      <TabBar tab={tab} reviewCount={reviewCount} onSelect={setTab} onAdd={addTransaction} />
      {draft && (
        <TransactionSheet
          draft={draft}
          accounts={accounts}
          categories={categories}
          onChange={onChange}
          onClose={() => setDraft(null)}
        />
      )}
    </>
  )
}
