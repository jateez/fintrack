import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, test } from 'bun:test'
import { supabaseConfig } from '../shared/supabase-config.ts'
import worker from '../worker/index.ts'

if (
  !supabaseConfig.url.startsWith('http://127.0.0.1') &&
  !supabaseConfig.url.startsWith('http://localhost')
) {
  throw new Error(`Refusing to run database tests against non-local Supabase: ${supabaseConfig.url}`)
}

type User = { client: SupabaseClient; token: string }

async function createUser(): Promise<User> {
  const client = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
    auth: { persistSession: false },
  })
  const { error } = await client.auth.signUp({
    email: `${crypto.randomUUID()}@example.com`,
    password: crypto.randomUUID(),
  })
  if (error) throw error
  const { data: token, error: tokenError } = await client.rpc('create_ingest_token', {
    p_label: 'Test',
  })
  if (tokenError) throw tokenError
  return { client, token }
}

function qrisEmail({ amount = '5.000', reference = '1', time = '21:18:51' } = {}): string {
  return `Berikut detail transaksi kamu di BRImo: Total Transaksi ${amount} Tujuan WARUNG CONTOH
    Nomor Referensi ${reference} Tanggal Transaksi 24 Dec 2026, ${time} WIB
    Jenis Transaksi QRIS Bayar Nama Merchant WARUNG CONTOH Lokasi Merchant JAKARTA
    Catatan - Nominal Rp${amount} Biaya Admin Rp0 INFORMASI:`
}

async function send(token: string, message: Record<string, unknown>) {
  const response = await worker.fetch(
    new Request('http://localhost/api/ingest', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'email', externalId: crypto.randomUUID(), ...message }),
    }),
  )
  return { status: response.status, body: await response.json() }
}

let owner: User
let stranger: User

beforeAll(async () => {
  owner = await createUser()
  stranger = await createUser()
})

describe('capturing messages', () => {
  test('a clear payment is saved once and its text is not kept', async () => {
    const message = { externalId: 'mail-1', body: qrisEmail() }
    expect(await send(owner.token, message)).toEqual({ status: 200, body: { result: 'created' } })
    expect(await send(owner.token, message)).toEqual({ status: 200, body: { result: 'duplicate' } })

    const { data: saved } = await owner.client.from('transactions').select()
    expect(saved).toHaveLength(1)
    expect(saved![0]).toMatchObject({
      kind: 'expense', amount: 5000, description: 'WARUNG CONTOH', status: 'confirmed',
    })
    const { data: messages } = await owner.client.from('messages').select('body, status')
    expect(messages).toEqual([{ body: null, status: 'parsed' }])
  })

  test('the same bank reference in another email is not counted twice', async () => {
    const result = await send(owner.token, { body: qrisEmail() })
    expect(result.body).toEqual({ result: 'duplicate' })
  })

  test('two real payments of the same amount are both kept', async () => {
    const result = await send(owner.token, { body: qrisEmail({ reference: '2', time: '21:20:00' }) })
    expect(result.body).toEqual({ result: 'created' })
  })

  test('a payment already entered by hand is flagged as a possible duplicate', async () => {
    const { data: account } = await owner.client
      .from('accounts').select('id').eq('provider', 'bri').single()
    await owner.client.from('transactions').insert({
      account_id: account!.id, kind: 'expense', amount: 77_000,
      occurred_at: '2026-12-24T10:00:00+07:00', description: 'Lunch',
    }).throwOnError()

    const body = qrisEmail({ amount: '77.000', reference: '3', time: '10:10:00' })
    expect((await send(owner.token, { body })).body).toEqual({ result: 'review' })
    const { data } = await owner.client.from('transactions').select().eq('reference', '3').single()
    expect(data).toMatchObject({ status: 'review', duplicate_of: expect.any(String) })
  })

  test('a merchant keeps the category it was given before', async () => {
    const { data: category } = await owner.client
      .from('categories').select('id').eq('name', 'Food & drinks').single()
    await owner.client.from('transactions')
      .update({ category_id: category!.id }).eq('reference', '1').throwOnError()

    await send(owner.token, { body: qrisEmail({ reference: '4', time: '08:00:00', amount: '9.000' }) })
    const { data } = await owner.client.from('transactions').select().eq('reference', '4').single()
    expect(data.category_id).toBe(category!.id)
  })

  test('an unfamiliar payment message waits with its text', async () => {
    const body = 'Pembayaran Rp25.000 ke Kopi Contoh berhasil'
    const result = await send(owner.token, { channel: 'notification', externalId: null, body })
    expect(result.body).toEqual({ result: 'unparsed' })
    const { data } = await owner.client.from('messages').select('body').eq('status', 'unparsed')
    expect(data).toEqual([{ body }])
  })

  test('plain text keeps quotes and line breaks intact', async () => {
    const body = 'Pembayaran "Kopi"\nRp18.000 berhasil'
    const response = await worker.fetch(
      new Request('http://localhost/api/ingest?channel=notification&sender=GoPay', {
        method: 'POST',
        headers: { Authorization: `Bearer ${owner.token}` },
        body,
      }),
    )
    expect(await response.json()).toEqual({ result: 'unparsed' })
    const { data } = await owner.client.from('messages').select('body').eq('sender', 'GoPay')
    expect(data).toEqual([{ body }])
  })

  test('a deleted payment stays deleted and other devices can see that', async () => {
    const before = new Date().toISOString()
    await owner.client.from('transactions')
      .update({ deleted_at: before }).eq('reference', '2').throwOnError()

    const body = qrisEmail({ reference: '2', time: '21:20:00' })
    expect((await send(owner.token, { body })).body).toEqual({ result: 'duplicate' })
    const { data } = await owner.client.from('transactions').select('reference, deleted_at, updated_at')
      .not('deleted_at', 'is', null)
    expect(data).toEqual([
      { reference: '2', deleted_at: expect.any(String), updated_at: expect.any(String) },
    ])
    expect(Date.parse(data![0].updated_at)).toBeGreaterThan(Date.parse(before) - 5_000)
  })
})

describe('an email and a notification about the same payment', () => {
  const notice = (minute: string, sender = 'BRI', amount = '45.000') => ({
    channel: 'notification', externalId: null, sender,
    body: `Pembayaran Rp${amount} berhasil`, receivedAt: `2026-12-24T15:${minute}:00+07:00`,
  })
  const email = (reference: string, minute: string) => ({
    body: qrisEmail({ amount: '45.000', reference, time: `15:${minute}:00` }),
  })
  const waiting = async (user: User) =>
    (await user.client.from('messages').select('id').eq('status', 'unparsed')).data!.length
  const saved = async (user: User) =>
    (await user.client.from('transactions').select('id')).data!.length

  test('counts once when the email comes first', async () => {
    const user = await createUser()
    expect((await send(user.token, email('a', '00'))).body).toEqual({ result: 'created' })
    expect((await send(user.token, notice('01'))).body).toEqual({ result: 'duplicate' })
    expect([await saved(user), await waiting(user)]).toEqual([1, 0])
  })

  test('counts once when the notification comes first', async () => {
    const user = await createUser()
    expect((await send(user.token, notice('00'))).body).toEqual({ result: 'unparsed' })
    expect((await send(user.token, email('a', '00'))).body).toEqual({ result: 'created' })
    expect([await saved(user), await waiting(user)]).toEqual([1, 0])
  })

  test('counts once when both arrive at the same moment', async () => {
    const user = await createUser()
    await Promise.all([send(user.token, email('a', '00')), send(user.token, notice('00'))])
    expect([await saved(user), await waiting(user)]).toEqual([1, 0])
  })

  test('keeps two real payments of the same amount', async () => {
    const user = await createUser()
    await send(user.token, email('a', '00'))
    await send(user.token, notice('00'))
    expect((await send(user.token, notice('03'))).body).toEqual({ result: 'unparsed' })
    expect((await send(user.token, email('b', '03'))).body).toEqual({ result: 'created' })
    expect([await saved(user), await waiting(user)]).toEqual([2, 0])
  })

  test('does not pair another bank, amount or time', async () => {
    const user = await createUser()
    await send(user.token, email('a', '00'))
    for (const other of [notice('01', 'GoPay'), notice('01', 'BRI', '46.000'), notice('30')]) {
      expect((await send(user.token, other)).body).toEqual({ result: 'unparsed' })
    }
    expect(await waiting(user)).toBe(3)
  })

  test('flags the email when the notification was already added by hand', async () => {
    const user = await createUser()
    const { data: account } = await user.client
      .from('accounts').select('id').eq('provider', 'bri').single()
    await user.client.from('transactions').insert({
      account_id: account!.id, kind: 'expense', amount: 45_000, source: 'notification',
      occurred_at: '2026-12-24T15:00:00+07:00', description: 'Added from notification',
    }).throwOnError()
    expect((await send(user.token, email('a', '00'))).body).toEqual({ result: 'review' })
  })
})

describe('access', () => {
  test('requests need a valid token and a valid message', async () => {
    expect((await send('wrong', { body: qrisEmail() })).status).toBe(401)
    expect((await send(owner.token, { channel: 'fax', body: 'x' })).status).toBe(400)
  })

  test('a stranger sees nothing and cannot use the owner\'s accounts', async () => {
    for (const table of ['transactions', 'messages']) {
      expect((await stranger.client.from(table).select()).data).toEqual([])
    }
    const { data: account } = await owner.client
      .from('accounts').select('id').eq('provider', 'bca').single()
    const { error } = await stranger.client.from('transactions').insert({
      account_id: account!.id, kind: 'expense', amount: 1, occurred_at: '2026-12-01T00:00:00Z',
    })
    expect(error).not.toBeNull()
  })

  test('signed-out visitors cannot read, and token hashes stay hidden', async () => {
    const visitor = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
      auth: { persistSession: false },
    })
    expect((await visitor.from('transactions').select()).error).not.toBeNull()
    expect((await visitor.rpc('create_ingest_token', { p_label: 'x' })).error).not.toBeNull()
    expect((await owner.client.from('ingest_tokens').select('token_hash')).error).not.toBeNull()
  })

  test('a removed token stops working', async () => {
    await stranger.client.from('ingest_tokens').delete().eq('label', 'Test').throwOnError()
    expect((await send(stranger.token, { body: qrisEmail() })).status).toBe(401)
  })
})
