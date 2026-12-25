import { useState, type SubmitEvent } from 'react'
import { ErrorNote } from '../components/ErrorNote.tsx'
import { useAction } from '../hooks/useAction.ts'
import { auth } from '../lib/supabase.ts'

export function SignIn() {
  const { isBusy, error, run } = useAction()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  function submit(event: SubmitEvent) {
    event.preventDefault()
    return run(async () => {
      const { error: failure } = await auth.signInWithPassword({ email, password })
      if (failure) throw failure
    })
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center p-6">
      <div className="card p-6">
        <div className="flex items-center gap-3">
          <img
            src="/icon.svg"
            alt=""
            width={44}
            height={44}
            className="size-11 rounded-xl border-2 border-line shadow-brutal-sm"
          />
          <div>
            <h1 className="text-xl font-bold tracking-tight">Fintrack</h1>
            <p className="text-xs text-muted">Offline-first spending tracker</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">
            Email
            <input
              type="email"
              className="field mt-1.5"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input
              type="password"
              className="field mt-1.5"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && <ErrorNote message={error} />}
          <button type="submit" className="button-primary w-full" disabled={isBusy}>
            {isBusy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  )
}
