export type IncomingMessage = {
  channel: 'email' | 'notification'
  externalId: string | null
  sender: string
  subject: string
  body: string
  receivedAt: string
}

export function readIncomingMessage(input: unknown): IncomingMessage | null {
  if (typeof input !== 'object' || input === null) return null

  const { channel, externalId, sender, subject, body, receivedAt } = input as Record<string, unknown>
  if (channel !== 'email' && channel !== 'notification') return null
  if (typeof body !== 'string' || !body.trim()) return null

  const received = typeof receivedAt === 'string' ? new Date(receivedAt) : new Date()
  if (Number.isNaN(received.getTime())) return null

  return {
    channel,
    externalId: typeof externalId === 'string' && externalId ? externalId : null,
    sender: typeof sender === 'string' ? sender : '',
    subject: typeof subject === 'string' ? subject : '',
    body,
    receivedAt: received.toISOString(),
  }
}
