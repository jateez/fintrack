import { useOnline } from '../hooks/useOnline.ts'
import { dayLabel, timeLabel } from '../lib/time.ts'
import type { LedgerSnapshot } from '../sync/ledger-store.ts'
import { ErrorNote } from './ErrorNote.tsx'

type Props = Pick<LedgerSnapshot, 'waitingCount' | 'lastSyncedAt' | 'syncError'>

export function SyncNote({ waitingCount, lastSyncedAt, syncError }: Props) {
  const isOnline = useOnline()
  if (isOnline) return syncError ? <ErrorNote message={syncError} /> : null

  return (
    <p role="status" className="mb-2 rounded-xl bg-line px-3 py-2 text-sm">
      <strong>Offline.</strong>{' '}
      {waitingCount > 0
        ? `${waitingCount} ${waitingCount === 1 ? 'change' : 'changes'} will upload when you reconnect.`
        : lastSyncedAt && `Last updated ${dayLabel(lastSyncedAt)}, ${timeLabel(lastSyncedAt)}.`}
    </p>
  )
}
