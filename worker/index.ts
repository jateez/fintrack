import { providerIn } from '../shared/providers.ts'
import { supabaseConfig } from '../shared/supabase-config.ts'
import { readIncomingMessage } from './incoming-message.ts'
import { findAmount } from './parsers/fields.ts'
import { parseMessage } from './parsers/index.ts'

const MAX_BODY_BYTES = 200_000

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname !== '/api/ingest') return reply(404, { error: 'Not found' })
    if (request.method !== 'POST') return reply(405, { error: 'Use POST' })
    return ingest(request)
  },
}

async function ingest(request: Request): Promise<Response> {
  const token = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') ?? '')?.[1]
  if (!token) return reply(401, { error: 'Missing token' })
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) {
    return reply(413, { error: 'Message is too large' })
  }

  const message = readIncomingMessage(await readBody(request))
  if (!message) return reply(400, { error: 'Invalid message' })

  const parsed = parseMessage(message.body)
  if (parsed.outcome === 'ignored') return reply(200, { result: 'ignored' })

  // Lets the database pair an email with the notification about the same payment.
  const provider = providerIn(message.sender) ?? providerIn(message.body)
  const amount = findAmount(message.body)

  const response = await fetch(`${supabaseConfig.url}/rest/v1/rpc/ingest_message`, {
    method: 'POST',
    headers: { apikey: supabaseConfig.publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      p_token: token,
      p_message: { ...message, provider, amount },
      p_transaction: parsed.outcome === 'parsed' ? parsed.transaction : null,
    }),
  })

  if (response.status === 401 || response.status === 403) {
    return reply(401, { error: 'Invalid token' })
  }
  if (!response.ok) {
    console.error('ingest_message failed', response.status, await response.text())
    return reply(502, { error: 'Could not save the message' })
  }
  return reply(200, { result: await response.json() })
}

/** Automation apps cannot always escape JSON, so plain text with details in the URL works too. */
async function readBody(request: Request): Promise<unknown> {
  if (request.headers.get('Content-Type')?.includes('application/json')) {
    return request.json().catch(() => null)
  }
  const details = Object.fromEntries(new URL(request.url).searchParams)
  return { ...details, body: await request.text() }
}

function reply(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}
