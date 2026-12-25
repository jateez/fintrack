import { auth, database } from '../lib/supabase.ts'
import type { Account, Category, UnreadMessage } from '../lib/types.ts'
import type { Change, Cursor, Pulled, ServerTransaction } from './changes.ts'

const PAGE_SIZE = 1000
// A slow write can commit just after a newer one was read, so look back a little.
const OVERLAP_MS = 60_000
const TRANSACTION_COLUMNS =
  'id, account_id, to_account_id, category_id, kind, amount, fee, occurred_at, description, ' +
  'source, status, review_reason, duplicate_of, updated_at, deleted_at'

export async function requireSession(): Promise<void> {
  const { data, error } = await auth.getSession()
  if (error) throw error
  if (!data.session) throw new Error('Sign in again to sync.')
}

export async function push(change: Change): Promise<void> {
  switch (change.type) {
    case 'saveTransaction':
      await database.from('transactions').upsert(change.transaction).throwOnError()
      return
    case 'deleteTransaction':
      await database
        .from('transactions')
        .update({ deleted_at: change.deletedAt })
        .eq('id', change.id)
        .throwOnError()
      return
    case 'settleMessage':
      await database
        .from('messages')
        .update({ status: change.status, body: null, transaction_id: change.transactionId })
        .eq('id', change.id)
        .throwOnError()
      return
    case 'addCategory':
      await database.from('categories').upsert(change.category).throwOnError()
  }
}

/** True when the server understood a change and refused it, so retrying cannot help. */
export function isRefusal(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false
  return /^2[23]/.test(String(error.code))
}

export async function pull(cursor: Cursor | null): Promise<Pulled> {
  const [accounts, categories, messages, changes] = await Promise.all([
    database.from('accounts').select('id, name, kind, provider').throwOnError(),
    database.from('categories').select('id, name, kind, color').throwOnError(),
    database
      .from('messages')
      .select('id, channel, sender, subject, body, received_at')
      .eq('status', 'unparsed')
      .order('received_at', { ascending: false })
      .throwOnError(),
    pullTransactions(cursor),
  ])
  return {
    accounts: accounts.data as Account[],
    categories: categories.data as Category[],
    messages: messages.data as UnreadMessage[],
    ...changes,
  }
}

async function pullTransactions(cursor: Cursor | null) {
  const transactions: ServerTransaction[] = []
  let position = cursor && {
    updatedAt: new Date(Date.parse(cursor.updatedAt) - OVERLAP_MS).toISOString(),
    id: '00000000-0000-0000-0000-000000000000',
  }

  for (;;) {
    let query = database.from('transactions').select(TRANSACTION_COLUMNS)
    if (position) {
      const { updatedAt, id } = position
      query = query.or(`updated_at.gt."${updatedAt}",and(updated_at.eq."${updatedAt}",id.gt.${id})`)
    }
    const { data } = await query.order('updated_at').order('id').limit(PAGE_SIZE).throwOnError()
    const page = data as unknown as ServerTransaction[]
    transactions.push(...page)

    const last = page.at(-1)
    if (last) position = { updatedAt: last.updated_at, id: last.id }
    if (page.length < PAGE_SIZE) break
  }

  const newest = transactions.at(-1)
  return {
    transactions,
    cursor: newest ? { updatedAt: newest.updated_at, id: newest.id } : cursor,
    isComplete: cursor === null,
  }
}
