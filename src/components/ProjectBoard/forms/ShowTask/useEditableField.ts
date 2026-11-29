'use client'

import { useCallback, useState } from 'react'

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
 * - `dirty`: whether the user has an unsaved draft.
 *
 * A new record (`recordId`) drops both the draft and the committed value. A
 * prop change keeps the user's draft (their explicit intent), and drops a
 * committed value.
 *
 * `same` compares two props values. Derived values that are rebuilt on every
 * render (an id list) need a content comparison, or every render would look
 * like a prop change.
 *
 * The prop-change adjustment runs during render (React's "adjusting state when
 * a prop changes" pattern), so a stale value is never painted.
 */
/** Where a write started: the record, and the host's value for the field then. */
export interface WriteStart<T> {
  recordId: string
  basis: T
}

export interface EditableField<T> {
  stored: T
  value: T
  dirty: boolean
  /**
   * `stored` is this form's own successful write, newer than the host's
   * props: show it rather than the host's (lagging) labels.
   */
  ownWrite: boolean
  /**
   * Where a write starting now starts from. A write captures it when it
   * starts and passes it to `commit` as `since`.
   */
  writeStart: WriteStart<T>
  /** The user changed the field in the editor. */
  set: (value: T) => void
  /** Drop the user's draft: the field shows `stored` again. */
  reset: () => void
  /**
   * A write of `value` succeeded: it is the stored value until props change.
   *
   * `since` is the `writeStart` captured when the write started. A write for
   * another record (the host switched records while it was pending) changes
   * nothing here. If the host's value has moved since then (it refreshed
   * while the write was pending: an optimistic update, a server-normalised
   * value, someone else's edit), the host's value is newer and stays the
   * stored value.
   *
   * The draft is dropped, unless `rebaseDraft` is given: then a draft the user
   * has open is kept, with the same change applied to it (a knowledge-base
   * link made while the editor is open must neither discard the user's
   * unsaved selection nor be undone by their next Save).
   */
  commit: (
    value: T,
    options: { since: WriteStart<T>; rebaseDraft?: (draft: T) => T }
  ) => void
}

type FieldState<T> = {
  recordId: string
  basis: T
  committed: { value: T } | null
  draft: { value: T } | null
}

export function useEditableField<T>(
  propsValue: T,
  recordId: string,
  same: (a: T, b: T) => boolean = Object.is
): EditableField<T> {
  const [state, setState] = useState<FieldState<T>>(() => ({
    recordId,
    basis: propsValue,
    committed: null,
    draft: null,
  }))
  let current = state
  if (current.recordId !== recordId) {
    current = { recordId, basis: propsValue, committed: null, draft: null }
  } else if (!same(current.basis, propsValue)) {
    current = { ...current, basis: propsValue, committed: null }
  }
  if (current !== state) setState(current)

  const set = useCallback(
    (value: T) => setState(s => ({ ...s, draft: { value } })),
    []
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
      }: { since: WriteStart<T>; rebaseDraft?: (draft: T) => T }
    ) =>
      setState(s =>
        s.recordId !== since.recordId
          ? s
          : {
              ...s,
              committed: same(s.basis, since.basis) ? { value } : s.committed,
              draft:
                s.draft && rebaseDraft
                  ? { value: rebaseDraft(s.draft.value) }
                  : null,
            }
      ),
    [same]
  )
  // The basis, not the raw props value: a host that rebuilds an equal value
  // every render (an id list) keeps one identity, so memos keyed on it hold.
  const stored = current.committed ? current.committed.value : current.basis
  return {
    stored,
    value: current.draft ? current.draft.value : stored,
    dirty: current.draft !== null,
    ownWrite: current.committed !== null,
    writeStart: { recordId: current.recordId, basis: current.basis },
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
