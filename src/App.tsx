import { useEffect, useMemo, useState } from 'react'
import { ErrorNote } from './components/ErrorNote.tsx'
import { SyncNote } from './components/SyncNote.tsx'
import { TabBar, type Tab } from './components/TabBar.tsx'
import { TransactionSheet, type Draft } from './components/TransactionSheet.tsx'
import { useLedgerStore, useSnapshot } from './hooks/useLedger.ts'
import { useNow } from './hooks/useNow.ts'
import { rememberedUser, watchUser } from './lib/supabase.ts'
import { monthOf } from './lib/time.ts'
import { Activity } from './screens/Activity.tsx'
import { Overview } from './screens/Overview.tsx'
import { Review } from './screens/Review.tsx'
import { Settings } from './screens/Settings.tsx'
import { SignIn } from './screens/SignIn.tsx'
import type { Change } from './sync/changes.ts'
import type { LedgerStore } from './sync/ledger-store.ts'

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
    return (
      <main className="mx-auto max-w-lg p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <SyncNote {...sync} />
        <p className="text-muted">Loading your data. This first time needs a connection.</p>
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
