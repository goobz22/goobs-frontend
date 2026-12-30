'use client'

import { useCallback, useState } from 'react'

/**
 * Where a write started: the record, which visit to it (a host that shows
 * another record and comes back starts a new visit), and how many times the
 * host had shown a value that was not one of this form's writes.
 */
export interface WriteStart {
  recordId: string
  visit: number
  foreignValues: number
}

export interface EditableField<T> {
  stored: T
  value: T
  /**
   * The user changed the field: their draft differs from `stored` and from
   * what it began over (by `same`). A field put back to its stored value is not changed (code review
   * round 16 of goobs-frontend#87: it was written, and a list built from an
   * ambiguous label refused a Save that changed nothing).
   */
  dirty: boolean
  /**
   * What was stored when the user began this change (`stored` without a
   * draft). A host refresh keeps the draft, so by the time it is saved `stored`
   * can hold someone else's newer value; this still says what was typed over.
   */
  replaces: T
  /**
   * `stored` is this form's own successful write, newer than the host's
   * props: show it rather than the host's (lagging) labels.
   */
  ownWrite: boolean
  /**
   * Where a write starting now starts from. A write captures it when it
   * starts and passes it to `commit` as `since`.
   */
  writeStart: WriteStart
  /** The user changed the field in the editor. */
  set: (value: T) => void
  /** Drop the user's draft: the field shows `stored` again. */
  reset: () => void
  /**
   * A write of `value` succeeded: it is the stored value until props change.
   *
   * `since` is the `writeStart` captured when the write started. A write for
   * another record, or for an earlier visit to this one (the host switched
   * records while it was pending, then came back), changes nothing here. If the host has shown a value since then that is not one of
   * this form's writes (an optimistic update, a server-normalised value,
   * someone else's edit), the host's value is newer and stays the stored
   * value. The host catching up on an earlier write of this form is not newer.
   *
   * The draft is dropped, unless `rebaseDraft` is given: then a draft the user
   * has open is kept, with the same change applied to it (a knowledge-base
   * link made while the editor is open must neither discard the user's
   * unsaved selection nor be undone by their next Save).
   */
  commit: (
    value: T,
    options: { since: WriteStart; rebaseDraft?: (draft: T) => T }
  ) => void
}

type FieldState<T> = {
  recordId: string
  /**
   * Which visit to the record this is. Every record switch starts a new one,
   * so a write that started before it never lands after it (the count below
   * starts again at 0 on each visit, so it cannot tell visits apart).
   */
  visit: number
  basis: T
  committed: { value: T } | null
  draft: { value: T; over: T } | null
  /** This form's successful writes the host has not shown yet, oldest first. */
  unechoed: readonly T[]
  /** How many props values so far were not one of this form's writes. */
  foreignValues: number
  /** The host inputs `basis` was resolved from (see `source` below). */
  source: string | undefined
}

const storedIn = <T>(state: FieldState<T>): T =>
  state.committed ? state.committed.value : state.basis

/**
 * One editable task field, holding the three values an edit form has to keep
 * apart:
 *
 * - `stored`: what is saved. This is the value the form last wrote
 *   successfully, until the host's props for the field change (the host
 *   refreshed, or someone else edited the record). Then it is the props value
 *   again. Without this, an edit opened before the host refreshes would start
 *   from the lagging props and write the old value back.
 * - `value`: what the editor shows and Save sends. This is the user's draft if
 *   they changed the field, else `stored`, so an untouched field always
 *   follows the record (a change made elsewhere is never overwritten).
 * - `dirty`: whether the user changed the field: a draft that differs from
 *   `stored` (by `same`). A field put back to its stored value is not a
 *   change, so a Save neither writes it nor refuses over it.
 *
 * A new record (`recordId`) drops both the draft and the committed value. A
 * prop change keeps the user's draft (their explicit intent). A props value
 * that is one of this form's own writes coming back is the host catching up:
 * writes made after it stay committed. Any other props value is newer than
 * this form's writes and drops the committed value.
 *
 * `same` compares two props values. Derived values that are rebuilt on every
 * render (an id list) need a content comparison, or every render would look
 * like a prop change.
 *
 * The prop-change adjustment runs during render (React's "adjusting state when
 * a prop changes" pattern), so a stale value is never painted.
 */
export function useEditableField<T>(
  propsValue: T,
  recordId: string,
  same: (a: T, b: T) => boolean = Object.is,
  /**
   * The host inputs a derived value is resolved from (a stored id and a
   * label), for a value looked up in a catalog. While they are unchanged, a
   * new value is the catalog catching up (it loaded after mount), not a new
   * host value: it replaces the basis and leaves this form's pending and
   * stored writes alone. Without it a late catalog counted as someone else's
   * change, so a pending save's commit was dropped and the sidebar went back
   * to the host's old label (code review round 28 of goobs-frontend#87).
   */
  source?: string,
  /**
   * Whether the host's value shows a write (default `same`): the host has
   * caught up on it, it is not pending, and it is never re-sent as this
   * form's own. A host that can only name a value coarsely (a label that
   * several rows share) shows a write by that name: by `same` it never
   * caught up, and every later Save re-sent the write over any change made
   * elsewhere (code review round 32 of goobs-frontend#87). `dirty` still
   * compares by `same`: picking one of the rows is a change.
   */
  shows: (host: T, written: T) => boolean = same
): EditableField<T> {
  const fresh = (visit: number): FieldState<T> => ({
    recordId,
    visit,
    basis: propsValue,
    committed: null,
    draft: null,
    unechoed: [],
    foreignValues: 0,
    source,
  })
  const [state, setState] = useState<FieldState<T>>(() => fresh(0))
  let current = state
  if (current.recordId !== recordId) {
    current = fresh(state.visit + 1)
  } else if (
    source !== undefined &&
    current.source === source &&
    !same(current.basis, propsValue)
  ) {
    // The same host inputs resolved anew: the catalog caught up.
    current = { ...current, basis: propsValue }
  } else if (!same(current.basis, propsValue)) {
    // The newest of this form's writes that the host now shows, if any.
    let caughtUp = -1
    current.unechoed.forEach((written, index) => {
      if (shows(propsValue, written)) caughtUp = index
    })
    const later = current.unechoed.slice(caughtUp + 1)
    current =
      caughtUp >= 0
        ? {
            ...current,
            basis: propsValue,
            unechoed: later,
            // A write made after the one the host caught up on stays stored.
            committed: later.length > 0 ? current.committed : null,
          }
        : {
            ...current,
            basis: propsValue,
            committed: null,
            unechoed: [],
            foreignValues: current.foreignValues + 1,
          }
  }
  // A new host value equal to the draft: there is nothing left to save, and a
  // later value from someone else must not turn it into a change again.
  if (
    current.basis !== state.basis &&
    current.draft &&
    same(current.draft.value, storedIn(current))
  )
    current = { ...current, draft: null }
  if (current.source !== source) current = { ...current, source }
  if (current !== state) setState(current)

  const set = useCallback(
    (value: T) =>
      setState(s => {
        // The whole change stands on what it began over, whatever a refresh
        // brings. Put back to that before one, there is no draft left.
        const over = s.draft ? s.draft.over : storedIn(s)
        const untouched = same(value, over) && same(over, storedIn(s))
        return { ...s, draft: untouched ? null : { value, over } }
      }),
    [same]
  )
  const reset = useCallback(
    () => setState(s => (s.draft ? { ...s, draft: null } : s)),
    []
  )
  const commit = useCallback(
    (
      value: T,
      {
        since,
        rebaseDraft,
      }: { since: WriteStart; rebaseDraft?: (draft: T) => T }
    ) =>
      setState(s =>
        s.recordId !== since.recordId || s.visit !== since.visit
          ? s
          : {
              ...s,
              ...(s.foreignValues === since.foreignValues &&
                (shows(s.basis, value) && s.unechoed.length === 0
                  ? // The host already shows what was written and nothing of
                    // this form's is waiting for it: nothing is pending.
                    { committed: null, unechoed: [] }
                  : // Pending until the host shows it. A write back to the
                    // host's value while an earlier write is still waiting
                    // keeps that earlier write too, so its late echo is
                    // catch-up, not someone else's change (code review round
                    // 17 of goobs-frontend#87: an unlinked article came back).
                    {
                      committed: { value },
                      unechoed: [...s.unechoed, value],
                    })),
              draft:
                s.draft && rebaseDraft
                  ? { ...s.draft, value: rebaseDraft(s.draft.value) }
                  : null,
            }
      ),
    [shows]
  )
  // The basis, not the raw props value: a host that rebuilds an equal value
  // every render (an id list) keeps one identity, so memos keyed on it hold.
  const stored = storedIn(current)
  return {
    stored,
    value: current.draft ? current.draft.value : stored,
    replaces: current.draft ? current.draft.over : stored,
    dirty:
      current.draft !== null &&
      !same(current.draft.value, stored) &&
      !same(current.draft.value, current.draft.over),
    // Only a write the host does not show yet: one equal to the host's value
    // (a write back to it, with an earlier write's echo still to come) is
    // never re-sent as this form's own.
    ownWrite:
      current.committed !== null &&
      !shows(current.basis, current.committed.value),
    writeStart: {
      recordId: current.recordId,
      visit: current.visit,
      foreignValues: current.foreignValues,
    },
    set,
    reset,
    commit,
  }
}

const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Id-list equality for `useEditableField`'s `same`: the same ids the same
 * number of times, in any order (a multiset comparison).
 */
export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const right = [...b].sort(byCodeUnit)
  return [...a].sort(byCodeUnit).every((id, index) => id === right[index])
}
