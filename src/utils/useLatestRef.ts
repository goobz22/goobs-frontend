'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * The latest value of a prop or state, for work that outlives the render that
 * made it: an event listener, a write that settles, an image that decodes.
 * The one home for the latest-ref pattern (`lint:latest-ref`).
 *
 * It is synced in a layout effect, during the commit, so anything that runs
 * after a commit sees that commit's value. A passive `useEffect` runs later
 * (after paint): until then a copy synced there still held the previous
 * render's value, so an Escape pressed in that window called the old
 * `onClose`, and a write that settled in it was told the form was still on the
 * record it had left (code review round 10 of goobs-frontend#87).
 *
 * The ref is read-only to callers: the value comes from the render. Its
 * identity never changes, so listing it in a hook's dependencies (as
 * `react-hooks/exhaustive-deps` asks) never re-runs that hook.
 *
 * @param value - The value this render holds.
 * @returns A stable ref whose `current` is the latest committed value.
 */
export function useLatestRef<T>(value: T): Readonly<RefObject<T>> {
  const ref = useRef(value)
  useLayoutEffect(() => {
    ref.current = value
  })
  return ref
}
