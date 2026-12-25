import { messageOf } from '../lib/errors.ts'
import { applyChange, mergePulled, type Change, type LedgerData } from './changes.ts'
import { LocalDatabase, type QueuedChange, type SavedLedger } from './local-database.ts'
import { isRefusal, pull, push, requireSession } from './server.ts'

export type LedgerSnapshot = LedgerData & {
  waitingCount: number
  lastSyncedAt: string | null
  syncError: string | null
}

/**
 * Holds the ledger in memory, saves it on the device, and syncs it when there is a connection.
 * Screens only ever read from here, so they work the same offline.
 */
export class LedgerStore {
  readonly #database: LocalDatabase
  readonly #listeners = new Set<() => void>()
  #ledger: SavedLedger
  #nextSequence: number
  #syncError: string | null = null
  #snapshot: LedgerSnapshot
  #activeSync: Promise<void> | null = null
  #isClosed = false

  private constructor(database: LocalDatabase, ledger: SavedLedger) {
    this.#database = database
    this.#ledger = ledger
    this.#nextSequence = ledger.queue.reduce((max, item) => Math.max(max, item.sequence), 0)
    this.#snapshot = this.#takeSnapshot()
  }

  static async open(userId: string): Promise<LedgerStore> {
    const database = await LocalDatabase.open(userId)
    const saved = await database.read()
    // Records come back in key order; merging nothing restores the display order.
    const data = mergePulled(
      saved.data,
      { ...saved.data, transactions: [], cursor: null, isComplete: false },
      [],
    )
    return new LedgerStore(database, { ...saved, data })
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  readonly getSnapshot = (): LedgerSnapshot => this.#snapshot

  /** Resolves once the changes are safe on this device; uploading happens afterwards. */
  async change(...changes: Change[]): Promise<void> {
    if (changes.length === 0) return
    const queuedItems: QueuedChange[] = []
    let nextData = this.#ledger.data
    for (const change of changes) {
      this.#nextSequence += 1
      queuedItems.push({ sequence: this.#nextSequence, change })
      nextData = applyChange(nextData, change)
    }
    this.#ledger = {
      ...this.#ledger,
      data: nextData,
      queue: [...this.#ledger.queue, ...queuedItems],
    }
    await this.#database.saveChanges(queuedItems, this.#ledger)
    this.#publish()
    void this.sync()
  }

  sync(): Promise<void> {
    this.#activeSync ??= this.#syncUntilSettled().finally(() => {
      this.#activeSync = null
      // A change made in the last moments of a sync still has to go out.
      if (this.#ledger.queue.length > 0 && this.#canSync() && !this.#syncError) void this.sync()
    })
    return this.#activeSync
  }

  close(): void {
    this.#isClosed = true
    this.#listeners.clear()
    this.#database.close()
  }

  async #syncUntilSettled(): Promise<void> {
    if (!this.#canSync()) return
    try {
      await requireSession()
      let refusal: string | null = null
      do {
        const uploadError = await this.#upload()
        if (uploadError) refusal = uploadError
        await this.#download()
      } while (this.#ledger.queue.length > 0 && !this.#isClosed)
      this.#syncError = refusal
    } catch (error) {
      this.#syncError = navigator.onLine ? messageOf(error) : null
    }
    this.#publish()
  }

  #canSync(): boolean {
    return navigator.onLine && !this.#isClosed
  }

  async #upload(): Promise<string | null> {
    let refusal: string | null = null
    let next: QueuedChange | undefined
    while ((next = this.#ledger.queue[0]) && !this.#isClosed) {
      try {
        await push(next.change)
      } catch (error) {
        if (!isRefusal(error)) throw error
        refusal = `A change could not be saved: ${messageOf(error)}`
        // Start over from the server's version to undo the refused change here.
        this.#ledger = { ...this.#ledger, cursor: null }
      }
      this.#ledger = { ...this.#ledger, queue: this.#ledger.queue.slice(1) }
      if (!this.#isClosed) await this.#database.removeFromQueue(next.sequence)
    }
    return refusal
  }

  async #download(): Promise<void> {
    const pulled = await pull(this.#ledger.cursor)
    if (this.#isClosed) return

    const previous = this.#ledger.data.transactions
    const waiting = this.#ledger.queue.map(({ change }) => change)
    this.#ledger = {
      ...this.#ledger,
      data: mergePulled(this.#ledger.data, pulled, waiting),
      cursor: pulled.cursor,
      lastSyncedAt: new Date().toISOString(),
    }
    await this.#database.saveSynced(previous, this.#ledger)
  }

  #publish(): void {
    if (this.#isClosed) return
    this.#snapshot = this.#takeSnapshot()
    for (const listener of this.#listeners) listener()
  }

  #takeSnapshot(): LedgerSnapshot {
    return {
      ...this.#ledger.data,
      waitingCount: this.#ledger.queue.length,
      lastSyncedAt: this.#ledger.lastSyncedAt,
      syncError: this.#syncError,
    }
  }
}
