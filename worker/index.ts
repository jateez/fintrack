import { providerIn } from '../shared/providers.ts'
import { supabaseConfig } from '../shared/supabase-config.ts'
import { readIncomingMessage } from './incoming-message.ts'
import { findAmount } from './parsers/fields.ts'
import { parseMessage } from './parsers/index.ts'

const MAX_BODY_BYTES = 200_000
const TOKEN_PATTERN = /^[a-f0-9]{64}$/i
const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
} as const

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
  if (!TOKEN_PATTERN.test(token)) return reply(401, { error: 'Invalid token' })

  const declaredLength = Number(request.headers.get('Content-Length') ?? 0)
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return reply(413, { error: 'Message is too large' })
  }

  const rawBody = await readBoundedText(request, MAX_BODY_BYTES)
  if (rawBody === null) return reply(413, { error: 'Message is too large' })

  const message = readIncomingMessage(parseIncomingPayload(request, rawBody))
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
    console.error('ingest_message failed', { status: response.status })
    return reply(502, { error: 'Could not save the message' })
  }
  return reply(200, { result: await response.json() })
}

/** Reads at most `limit` UTF-8 bytes from the request stream, even under chunked encoding. */
async function readBoundedText(request: Request, limit: number): Promise<string | null> {
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(merged)
}

/** Automation apps cannot always escape JSON, so plain text with details in the URL works too. */
function parseIncomingPayload(request: Request, rawBody: string): unknown {
  if (request.headers.get('Content-Type')?.includes('application/json')) {
    try {
      return JSON.parse(rawBody)
    } catch {
      return null
    }
  }
  const details = Object.fromEntries(new URL(request.url).searchParams)
  return { ...details, body: rawBody }
}

function reply(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: SECURITY_HEADERS })
}
