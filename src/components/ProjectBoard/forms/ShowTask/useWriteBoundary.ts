'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { refusalMessage } from '../../../../utils/refusalMessage'

/**
 * One write's completion and error boundary, shared by every save in the task
 * form (the task edit, a knowledge-base link, the resolution, the company and
 * customer notes, and the meeting actions), so they cannot drift apart:
 *
 * - A write in flight blocks a second one for the same record synchronously
 *   (a ref, so two clicks before React re-renders still write once) and in
 *   the UI (`pending`).
 * - Only the WRITE decides success. `afterWrite` (commit local state, close
 *   the editor, log history) runs after it, outside its error path, so a
 *   problem there is never reported as a failed save that invites a
 *   duplicate retry.
 * - A refusal is kept in `error` for the caller to show; the caller's draft is
 *   untouched, so the user can retry.
 * - Everything belongs to the RECORD the write started on (`recordId`). A
 *   host may keep the form mounted and switch records while a write is in
 *   flight: the new record is not pending, does not show the old record's
 *   refusal (each record keeps its own message), and `afterWrite` is told the
 *   form has moved on (`current`).
 * - A problem that surfaces after the write succeeded (its case history
 *   failed) is reported through `afterWrite`'s `report`, which shows it only
 *   while that write is still the latest for its record: a late failure from
 *   an earlier write never covers a newer one. Anything `afterWrite` itself
 *   throws is reported the same way ("Changes saved, but ..."), and `run()`
 *   still resolves.
 */
export interface WriteContext {
  /** The form is still on the record this write started on. */
  current: boolean
  /** Show a post-write problem, unless a newer write has started since. */
  report: (message: string) => void
}

export interface WriteBoundary {
  /** A write for the current record is in flight. */
  pending: boolean
  /** The current record's refusal or post-write problem, if any. */
  error: string | null
  /** Set or clear the current record's message. */
  setError: (message: string | null) => void
  /** Synchronous pending check, for handlers that run before a re-render. */
  isPending: () => boolean
  /**
   * Run one write. `actionFallback` replaces the boundary's sentence for a
   * refusal that carries no readable text, so one boundary can serve several
   * actions (schedule, confirm, reschedule or cancel a meeting).
   *
   * `afterWrite` returns `undefined`, not `void`, so an async callback does
   * not typecheck: its rejection would escape the boundary's try/catch.
   */
  run: (
    write: () => Promise<void> | void,
    afterWrite: (context: WriteContext) => undefined,
    actionFallback?: string
  ) => Promise<void>
}

type BoundaryState = {
  pending: readonly string[]
  /** One message per record: a late message for one never replaces another's. */
  errors: Readonly<Record<string, string>>
}

function withoutRecord(
  errors: Readonly<Record<string, string>>,
  recordId: string
): Readonly<Record<string, string>> {
  if (!(recordId in errors)) return errors
  const next = { ...errors }
  delete next[recordId]
  return next
}

export function useWriteBoundary(
  fallbackMessage: string,
  recordId: string
): WriteBoundary {
  const pendingRef = useRef(new Set<string>())
  // The newest write per record, so a late report from an older one is dropped.
  const latestWriteRef = useRef(new Map<string, number>())
  // The record the form shows now, for writes that settle after a switch.
  const shownRecordRef = useRef(recordId)
  useEffect(() => {
    shownRecordRef.current = recordId
  })
  const [state, setState] = useState<BoundaryState>({
    pending: [],
    errors: {},
  })

  const showFor = useCallback(
    (forRecord: string, message: string) =>
      setState(s => ({ ...s, errors: { ...s.errors, [forRecord]: message } })),
    []
  )
  const setError = useCallback(
    (message: string | null) =>
      setState(s => ({
        ...s,
        errors:
          message === null
            ? withoutRecord(s.errors, recordId)
            : { ...s.errors, [recordId]: message },
      })),
    [recordId]
  )
  const isPending = useCallback(
    () => pendingRef.current.has(recordId),
    [recordId]
  )
  const run = useCallback(
    async (
      write: () => Promise<void> | void,
      afterWrite: (context: WriteContext) => undefined,
      actionFallback?: string
    ) => {
      const forRecord = recordId
      if (pendingRef.current.has(forRecord)) return
      pendingRef.current.add(forRecord)
      const writeNumber = (latestWriteRef.current.get(forRecord) ?? 0) + 1
      latestWriteRef.current.set(forRecord, writeNumber)
      const isLatest = () =>
        latestWriteRef.current.get(forRecord) === writeNumber
      setState(s => ({
        pending: [...s.pending, forRecord],
        errors: withoutRecord(s.errors, forRecord),
      }))
      let saved = false
      try {
        await write()
        saved = true
      } catch (failure) {
        showFor(
          forRecord,
          refusalMessage(failure, actionFallback ?? fallbackMessage)
        )
      } finally {
        pendingRef.current.delete(forRecord)
        setState(s => ({
          ...s,
          pending: s.pending.filter(id => id !== forRecord),
        }))
      }
      if (!saved) return
      const report = (message: string) => {
        if (isLatest()) showFor(forRecord, message)
      }
      try {
        afterWrite({
          current: shownRecordRef.current === forRecord,
          report,
        })
      } catch (problem) {
        // The write is saved; only what follows it failed. Say so (never "the
        // save failed", which would invite a duplicate retry), and never let it
        // escape as an unhandled rejection from a click handler.
        report(
          `Changes saved, but the form could not finish updating: ${refusalMessage(
            problem,
            'an unexpected error'
          )}`
        )
      }
    },
    [recordId, fallbackMessage, showFor]
  )
  return {
    pending: state.pending.includes(recordId),
    error: state.errors[recordId] ?? null,
    setError,
    isPending,
    run,
  }
}

/**
 * Latest-only reporting for a surface whose writes have their own pending
 * and error handling (comments). `begin()` marks a new write and returns its
 * reporter, which shows a message only while that write is still the
 * surface's newest, so a late post-write failure never covers a newer write's
 * state.
 */
export function useLatestReporter(
  show: (message: string) => void
): () => (message: string) => void {
  const latestRef = useRef(0)
  return useCallback(() => {
    const mine = ++latestRef.current
    return (message: string) => {
      if (latestRef.current === mine) show(message)
    }
  }, [show])
}
