'use client'

import { useCallback, useRef, useState } from 'react'
import { refusalMessage } from '../../../../utils/refusalMessage'

/**
 * One write's completion and error boundary, shared by every save in the task
 * form (the task edit, a knowledge-base link, the resolution, and the company
 * and customer notes), so they cannot drift apart:
 *
 * - A write in flight blocks a second one synchronously (a ref, so two clicks
 *   before React re-renders still write once) and in the UI (`pending`).
 * - Only the WRITE decides success. `afterWrite` (commit local state, close
 *   the editor, log history) runs after it, outside its error path, so a
 *   problem there is never reported as a failed save that invites a
 *   duplicate retry.
 * - A refusal is kept in `error` for the caller to show; the caller's draft is
 *   untouched, so the user can retry.
 */
export interface WriteBoundary {
  pending: boolean
  error: string | null
  setError: (message: string | null) => void
  /** Synchronous pending check, for handlers that run before a re-render. */
  isPending: () => boolean
  run: (
    write: () => Promise<void> | void,
    afterWrite: () => void
  ) => Promise<void>
}

export function useWriteBoundary(fallbackMessage: string): WriteBoundary {
  const pendingRef = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isPending = useCallback(() => pendingRef.current, [])
  const run = useCallback(
    async (write: () => Promise<void> | void, afterWrite: () => void) => {
      if (pendingRef.current) return
      pendingRef.current = true
      setPending(true)
      setError(null)
      let saved = false
      try {
        await write()
        saved = true
      } catch (failure) {
        setError(refusalMessage(failure, fallbackMessage))
      } finally {
        pendingRef.current = false
        setPending(false)
      }
      if (saved) afterWrite()
    },
    [fallbackMessage]
  )
  return { pending, error, setError, isPending, run }
}
