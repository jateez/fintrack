import { useRef, useState } from 'react'
import { messageOf } from '../lib/errors.ts'

/** Runs one change at a time (ref-guarded against rapid double-taps) and exposes progress and failure. */
export function useAction() {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)

  async function run(action: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setIsBusy(true)
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      busyRef.current = false
      setIsBusy(false)
    }
  }

  return { isBusy, error, run }
}
