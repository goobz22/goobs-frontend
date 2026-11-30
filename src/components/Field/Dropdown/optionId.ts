/**
 * The ONE resolution of a picked dropdown option to the string its onChange emits: the option's
 * `_id` when it carries a non-empty one, otherwise the option's own `value`, coerced to string.
 *
 * This is the Regular `<Dropdown>`'s documented contract, and it is a single home on purpose.
 * `FilterSection`'s searchable branch used to hand-roll `opt?._id ?? ''`, so a filter dropdown
 * whose options carry no `_id` emitted `''` (the "no filter" value) once it reached 8 options
 * and switched from the Regular variant to `<SearchableSimple>`. The control rendered and took
 * the pick, but filtered nothing: the same option emitted its value at 7 options and `''` at 8.
 * Both variants now resolve through here, so the variant is presentation only.
 *
 * Run: bun test ./scripts/__tests__/dropdown-option-id.test.ts
 */
export function resolveOptionId(option: {
  value: string | number
  _id?: string | null
}): string {
  return option._id != null && option._id !== ''
    ? String(option._id)
    : String(option.value)
}

/**
 * The string the option a dropdown currently holds would emit, or `null` when
 * it cannot be told: the value names no option, or it is a label that more
 * than one option carries. An option's `_id` (or, without one, its `value`)
 * equal to the held value names it first; otherwise a label held by exactly
 * one option (an uncontrolled dropdown holds the picked option's label).
 *
 * A pick that would emit this string is no change (like a native `<select>`,
 * which fires no change event then): the variants close the menu and report
 * nothing. Unknown (`null`) always reports, so a pick between same-named
 * options is never lost (code review round 17 of goobs-frontend#87).
 */
export function heldOptionId(
  options: readonly { value: string | number; _id?: string | null }[],
  value: string | number | null | undefined
): string | null {
  if (value == null) return null
  const held = String(value)
  if (options.some(option => resolveOptionId(option) === held)) return held
  const named = options.filter(option => String(option.value) === held)
  return named.length === 1 && named[0] ? resolveOptionId(named[0]) : null
}
