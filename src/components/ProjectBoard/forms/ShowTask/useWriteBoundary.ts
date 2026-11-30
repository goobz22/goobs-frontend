'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useLatestRef } from '../../../../utils/useLatestRef'
import { refusalMessage } from '../../../../utils/refusalMessage'

/**
 * One write's completion and error boundary, shared by every save in the task
 * form (the task edit, a knowledge-base link, the resolution, the company and
 * customer notes, and the meeting actions), so they cannot drift apart:
 *
 * - A write in flight blocks a second one for the same record synchronously
 *   (a ref, so two clicks before React re-renders still write once) and in
 *   the UI (`pending`). Surfaces that write the same record pass one shared
 *   `useWriteLock`: each keeps its own refusal, so cancelling one editor
 *   never hides another's, while a write from any of them blocks them all.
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
  /**
   * Drop a record's message now: the form reset what it was about (a host
   * switching records drops that record's drafts and closes its editors). A
   * message that lands later, from a write still in flight, is kept for the
   * record: unseen, it is the only sign that write failed (code review round
   * 20 of goobs-frontend#87).
   */
  forget: (recordId: string) => void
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

/**
 * Single-flight per record: the one home for "a write for this record is in
 * flight". Synchronous (`acquire` refuses a second write before React
 * re-renders) and rendered (`pending`), keyed by record so a host that
 * switches records never shows or blocks the next one with the last one's
 * write.
 */
export interface WriteLock {
  /** The records with a write in flight. */
  pending: readonly string[]
  /** Synchronous check, for handlers that run before a re-render. */
  has: (recordId: string) => boolean
  /** Take the record's lock; false (and nothing taken) when it is held. */
  acquire: (recordId: string) => boolean
  release: (recordId: string) => void
}

export function useWriteLock(): WriteLock {
  const heldRef = useRef(new Set<string>())
  const [pending, setPending] = useState<readonly string[]>([])
  const has = useCallback(
    (recordId: string) => heldRef.current.has(recordId),
    []
  )
  const acquire = useCallback((recordId: string) => {
    if (heldRef.current.has(recordId)) return false
    heldRef.current.add(recordId)
    setPending(held => [...held, recordId])
    return true
  }, [])
  const release = useCallback((recordId: string) => {
    heldRef.current.delete(recordId)
    setPending(held => held.filter(id => id !== recordId))
  }, [])
  return useMemo(
    () => ({ pending, has, acquire, release }),
    [pending, has, acquire, release]
  )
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
  recordId: string,
  sharedLock?: WriteLock
): WriteBoundary {
  const ownLock = useWriteLock()
  const lock = sharedLock ?? ownLock
  // The newest write per record, so a late report from an older one is dropped.
  const latestWriteRef = useRef(new Map<string, number>())
  // The record the form shows now, for writes that settle after a switch.
  const shownRecordRef = useLatestRef(recordId)
  // One message per record: a late message for one never replaces another's.
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({})

  const showFor = useCallback(
    (forRecord: string, message: string) =>
      setErrors(shown => ({ ...shown, [forRecord]: message })),
    []
  )
  const setError = useCallback(
    (message: string | null) =>
      setErrors(shown =>
        message === null
          ? withoutRecord(shown, recordId)
          : { ...shown, [recordId]: message }
      ),
    [recordId]
  )
  const forget = useCallback(
    (forRecord: string) => setErrors(shown => withoutRecord(shown, forRecord)),
    []
  )
  const { has, acquire, release } = lock
  const isPending = useCallback(() => has(recordId), [has, recordId])
  const run = useCallback(
    async (
      write: () => Promise<void> | void,
      afterWrite: (context: WriteContext) => undefined,
      actionFallback?: string
    ) => {
      const forRecord = recordId
      if (!acquire(forRecord)) return
      const writeNumber = (latestWriteRef.current.get(forRecord) ?? 0) + 1
      latestWriteRef.current.set(forRecord, writeNumber)
      const isLatest = () =>
        latestWriteRef.current.get(forRecord) === writeNumber
      setErrors(shown => withoutRecord(shown, forRecord))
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
        release(forRecord)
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
    [recordId, fallbackMessage, showFor, acquire, release, shownRecordRef]
  )
  return {
    pending: lock.pending.includes(recordId),
    error: errors[recordId] ?? null,
    setError,
    forget,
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
