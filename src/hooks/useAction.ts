import { useState } from 'react'
import { messageOf } from '../lib/errors.ts'

/** Runs one change at a time and exposes its progress and failure. */
export function useAction() {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setIsBusy(true)
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      setIsBusy(false)
    }
  }

  return { isBusy, error, run }
}
