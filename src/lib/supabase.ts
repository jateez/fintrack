import { AuthClient } from '@supabase/auth-js'
import { PostgrestClient } from '@supabase/postgrest-js'
import { supabaseConfig } from '../../shared/supabase-config.ts'

const REQUEST_TIMEOUT_MS = 20_000
const SESSION_KEY = 'fintrack-auth'
const USER_KEY = 'fintrack-user'

// Only login and database access are used, so the much larger supabase-js bundle is avoided.
const { url, publishableKey } = supabaseConfig
const headers = { apikey: publishableKey }

export const auth = new AuthClient({
  url: `${url}/auth/v1`,
  headers,
  storageKey: SESSION_KEY,
  detectSessionInUrl: false,
})

export const database = new PostgrestClient(`${url}/rest/v1`, {
  headers,
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const { data } = await auth.getSession()
    const request = new Request(input, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    if (data.session) request.headers.set('Authorization', `Bearer ${data.session.access_token}`)
    return fetch(request)
  },
})

export function rememberedUser(): string | null {
  return localStorage.getItem(USER_KEY)
}

/** An expired login that cannot be renewed offline still counts as signed in. */
export function watchUser(onChange: (userId: string | null) => void): () => void {
  const { data } = auth.onAuthStateChange((_event, session) => {
    if (session) {
      localStorage.setItem(USER_KEY, session.user.id)
      onChange(session.user.id)
    } else if (!localStorage.getItem(SESSION_KEY)) {
      localStorage.removeItem(USER_KEY)
      onChange(null)
    }
  })
  return () => data.subscription.unsubscribe()
}
