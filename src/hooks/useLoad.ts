import { useEffect, useState } from 'react'
import { messageOf } from '../lib/errors.ts'

type LoadState<T> = { data: T | null; error: string | null }

/** Loads data for `key`, keeping the previous result on screen until the next one arrives. */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<LoadState<T>>({ data: null, error: null })

  useEffect(() => {
    let isCurrent = true
    load().then(
      (data) => isCurrent && setState({ data, error: null }),
      (error: unknown) =>
        isCurrent &&
        setState((previous) => ({ ...previous, error: messageOf(error) })),
    )
    return () => {
      isCurrent = false
    }
    // `key` identifies everything `load` depends on.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return state
}
