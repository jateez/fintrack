import type { Draft } from '../components/TransactionSheet.tsx'
import { providerIn } from '../../shared/providers.ts'
import { findAmount } from '../../worker/parsers/fields.ts'
import type { Account, UnreadMessage } from './types.ts'

export function walletAccount(text: string, accounts: Account[]): Account | undefined {
  const provider = providerIn(text)
  return accounts.find((account) => account.kind === 'ewallet' && account.provider === provider)
}

/** Prefills what can be guessed; the person checks it before saving. */
export function draftFromMessage(message: UnreadMessage, accounts: Account[]): Draft {
  const provider = providerIn(message.sender) ?? providerIn(message.body)
  const account = provider && accounts.find((candidate) => candidate.provider === provider)
  return {
    messageId: message.id,
    messageText: message.body,
    amount: findAmount(message.body) ?? undefined,
    account_id: account ? account.id : undefined,
    occurred_at: message.received_at,
    source: message.channel,
  }
}
