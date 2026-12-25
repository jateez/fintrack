import type { Transaction } from '../lib/types.ts'
import type { Change, Cursor, LedgerData } from './changes.ts'

export type QueuedChange = { sequence: number; change: Change }

type Details = Omit<LedgerData, 'transactions'> & {
  cursor: Cursor | null
  lastSyncedAt: string | null
}

export type SavedLedger = { data: LedgerData; queue: QueuedChange[] } & Pick<
  Details,
  'cursor' | 'lastSyncedAt'
>

type Stores = Record<'transactions' | 'queue' | 'details', IDBObjectStore>

const STORE_NAMES = ['transactions', 'queue', 'details'] as const
const DETAILS_KEY = 'details'

const databaseName = (userId: string) => `fintrack-${userId}`

/** Everything the app needs to run without a connection, kept in this browser. */
export class LocalDatabase {
  readonly #connection: IDBDatabase

  private constructor(connection: IDBDatabase) {
    this.#connection = connection
  }

  static async open(userId: string): Promise<LocalDatabase> {
    const request = indexedDB.open(databaseName(userId), 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('transactions', { keyPath: 'id' })
      request.result.createObjectStore('queue', { keyPath: 'sequence' })
      request.result.createObjectStore('details')
    }
    const connection = await settled(request)
    connection.onversionchange = () => connection.close()
    return new LocalDatabase(connection)
  }

  static delete(userId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase(databaseName(userId))
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
      request.onblocked = () =>
        reject(new Error('Close other Fintrack tabs first so local data can be removed.'))
    })
  }

  async read(): Promise<SavedLedger> {
    const stores = this.#stores('readonly')
    const [transactions, queue, details] = await Promise.all([
      settled<Transaction[]>(stores.transactions.getAll()),
      settled<QueuedChange[]>(stores.queue.getAll()),
      settled<Details | undefined>(stores.details.get(DETAILS_KEY)),
    ])
    const { cursor = null, lastSyncedAt = null, ...lists } = details ?? {}
    const { accounts = [], categories = [], messages = [] } = lists as Partial<LedgerData>
    return { data: { accounts, categories, messages, transactions }, queue, cursor, lastSyncedAt }
  }

  async saveChanges(items: QueuedChange[], ledger: SavedLedger): Promise<void> {
    await this.#write((stores) => {
      for (const queued of items) {
        stores.queue.put(queued)
        const { change } = queued
        if (change.type === 'saveTransaction') stores.transactions.put(change.transaction)
        if (change.type === 'deleteTransaction') stores.transactions.delete(change.id)
      }
      stores.details.put(detailsOf(ledger), DETAILS_KEY)
    })
  }

  async removeFromQueue(sequence: number): Promise<void> {
    await this.#write((stores) => stores.queue.delete(sequence))
  }

  /** Writes only the transactions that differ, so a routine sync stays cheap. */
  async saveSynced(previous: Transaction[], ledger: SavedLedger): Promise<void> {
    const known = new Map(previous.map((transaction) => [transaction.id, transaction]))
    await this.#write((stores) => {
      for (const transaction of ledger.data.transactions) {
        if (known.get(transaction.id) !== transaction) stores.transactions.put(transaction)
        known.delete(transaction.id)
      }
      for (const id of known.keys()) stores.transactions.delete(id)
      stores.details.put(detailsOf(ledger), DETAILS_KEY)
    })
  }

  close(): void {
    this.#connection.close()
  }

  #stores(mode: IDBTransactionMode): Stores {
    const transaction = this.#connection.transaction(STORE_NAMES, mode)
    return {
      transactions: transaction.objectStore('transactions'),
      queue: transaction.objectStore('queue'),
      details: transaction.objectStore('details'),
    }
  }

  #write(action: (stores: Stores) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const stores = this.#stores('readwrite')
      const { transaction } = stores.details
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      action(stores)
    })
  }
}

function detailsOf({ data, cursor, lastSyncedAt }: SavedLedger): Details {
  const { accounts, categories, messages } = data
  return { accounts, categories, messages, cursor, lastSyncedAt }
}

function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
