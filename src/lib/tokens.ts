import { database } from './supabase.ts'
import type { IngestToken } from './types.ts'

export async function loadTokens(): Promise<IngestToken[]> {
  const { data } = await database
    .from('ingest_tokens')
    .select('id, label, created_at, last_used_at')
    .order('created_at')
    .throwOnError()
  return data
}

export async function createToken(label: string): Promise<string> {
  const { data } = await database.rpc('create_ingest_token', { p_label: label }).throwOnError()
  return data
}

export async function deleteToken(id: string): Promise<void> {
  await database.from('ingest_tokens').delete().eq('id', id).throwOnError()
}
