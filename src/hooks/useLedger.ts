import { useEffect, useState, useSyncExternalStore } from 'react'
import { messageOf } from '../lib/errors.ts'
import { LedgerStore, type LedgerSnapshot } from '../sync/ledger-store.ts'

/** Opens the saved ledger and syncs whenever the app returns to view or goes back online. */
export function useLedgerStore(userId: string) {
  const [store, setStore] = useState<LedgerStore | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isCurrent = true
    let opened: LedgerStore | null = null

    const sync = () => {
      if (document.visibilityState === 'visible') void opened?.sync()
    }

    LedgerStore.open(userId).then(
      (next) => {
        if (!isCurrent) return next.close()
        opened = next
        setStore(next)
        sync()
      },
      (failure: unknown) => isCurrent && setError(messageOf(failure)),
    )
    void navigator.storage?.persist?.()

    document.addEventListener('visibilitychange', sync)
    window.addEventListener('online', sync)
    return () => {
      isCurrent = false
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('online', sync)
      opened?.close()
    }
  }, [userId])

  return { store, error }
}

export function useSnapshot(store: LedgerStore): LedgerSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
