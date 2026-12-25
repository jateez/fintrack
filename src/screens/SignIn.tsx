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
      <h1 className="text-2xl font-semibold">Fintrack</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm">
          Email
          <input
            type="email"
            className="field mt-1"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="block text-sm">
          Password
          <input
            type="password"
            className="field mt-1"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error && <ErrorNote message={error} />}
        <button type="submit" className="button-primary w-full" disabled={isBusy}>
          Sign in
        </button>
      </form>
    </main>
  )
}
