import { useOnline } from '../hooks/useOnline.ts'
import { dayLabel, timeLabel } from '../lib/time.ts'
import type { LedgerSnapshot } from '../sync/ledger-store.ts'
import { ErrorNote } from './ErrorNote.tsx'

type Props = Pick<LedgerSnapshot, 'waitingCount' | 'lastSyncedAt' | 'syncError'>

export function SyncNote({ waitingCount, lastSyncedAt, syncError }: Props) {
  const isOnline = useOnline()
  if (isOnline) return syncError ? <ErrorNote message={syncError} /> : null

  return (
    <output className="mb-3 block rounded-lg border-2 border-line bg-tag px-3 py-2 text-sm shadow-brutal-sm">
      <strong className="font-bold">Offline</strong>
      <span className="text-muted">
        {' · '}
        {waitingCount > 0
          ? `${waitingCount} ${waitingCount === 1 ? 'change' : 'changes'} queued for sync`
          : lastSyncedAt
            ? `Synced ${dayLabel(lastSyncedAt)}, ${timeLabel(lastSyncedAt)}`
            : 'Waiting for connection'}
      </span>
    </output>
  )
}
