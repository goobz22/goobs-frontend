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
  return String(resolveOptionValue(option))
}

/**
 * What a picked option stores, keeping its type: the option's `_id` when it
 * carries a non-empty one, otherwise its own `value` as it is (a number stays
 * a number, for a form whose schema expects one). `resolveOptionId` is its
 * string form, the one every emitted string and comparison uses (code review
 * round 19 of goobs-frontend#87: a bound write through resolveOptionId stored
 * '2' for the option 2, and a numeric schema refused the form).
 */
export function resolveOptionValue(option: {
  value: string | number
  _id?: string | null
}): string | number {
  return option._id != null && option._id !== '' ? option._id : option.value
}

/**
 * The string the option a dropdown currently holds would emit, or `null` when
 * it cannot be told. The held value names an option by its resolved id (its
 * `_id`, or without one its `value`) or by its label (an uncontrolled dropdown
 * holds the picked option's label). It is told only when every option it names
 * either way resolves to the same string: a label two options carry, or a
 * label that is also another option's resolved id, names neither (code review
 * round 19 of goobs-frontend#87: `[{value:'Red', _id:'r1'}, {value:'Red'}]`
 * holding the label 'Red' of r1 counted the second as held, and its pick was
 * dropped).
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
  const named = new Set(
    options
      .filter(
        option =>
          resolveOptionId(option) === held || String(option.value) === held
      )
      .map(resolveOptionId)
  )
  const [only] = named
  return named.size === 1 && only !== undefined ? only : null
}

/**
 * The typed value of the option that emits `emitted` (the inverse of
 * resolveOptionId), or `emitted` itself when no option emits it. For a field
 * that hands a dropdown's string onChange to a form whose schema is typed
 * (Form.AutoFields' enum: a numeric enum stored '2', and its own schema
 * refused it, code review round 21 of goobs-frontend#87).
 */
export function optionValueOf(
  options: readonly { value: string | number; _id?: string | null }[],
  emitted: string
): string | number {
  const option = options.find(candidate => resolveOptionId(candidate) === emitted)
  return option ? resolveOptionValue(option) : emitted
}
