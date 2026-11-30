import { useRef } from 'react'

/**
 * Whether a pick is a change, for the single-select dropdowns (Regular and
 * SearchableSimple): the one home of the rule.
 *
 * A pick of the held option (`heldOptionId`) is no change, as in a native
 * `<select>`, which fires no change event then (code review round 17 of
 * goobs-frontend#87). But the held option is the `value` prop, and a parent
 * that applies a change asynchronously still holds the old value: picking
 * another option and then the held one again dropped the second pick, and
 * the parent then applied the first (code review round 25). So a pick back
 * to the held option is a change while a different pick, reported against
 * that same held value, is still pending. A parent that refused a pick (it
 * kept the value) can still be sent it again: that pick is not the held one.
 */
export function useHeldPick(heldId: string | null): {
  /** Whether a pick that emits `selectedId` is no change. */
  isNoChange: (selectedId: string) => boolean
  /** Record a pick that was reported. */
  reported: (selectedId: string) => void
} {
  const pending = useRef<{ id: string; against: string | null } | null>(null)
  return {
    isNoChange: selectedId => {
      const last = pending.current
      const awaiting =
        last !== null && last.against === heldId && last.id !== heldId
      return selectedId === heldId && !awaiting
    },
    reported: selectedId => {
      pending.current = { id: selectedId, against: heldId }
    },
  }
}
