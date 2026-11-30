/**
 * The kebab-case slug behind a component's fallback test selector.
 *
 * Tabs (`data-tab-id`, and the `tab-` / `tabpanel-` ids built from it) and
 * FilterSection (`data-field` on its dropdowns, toggles, date ranges and
 * clusters) fall back to a slug of a visible label when the caller passes no
 * explicit id. Tests and consumers select on that slug, so its output is
 * pinned: lower-case the label, turn every run of characters outside
 * `[A-Za-z0-9_]` into one `-`, and drop a `-` at either end.
 * "Order History" gives "order-history"; "  Q3 / Q4 (draft)  " gives
 * "q3-q4-draft"; a label with no letter, digit or `_` gives "".
 *
 * Both components used to carry their own copy, a chain of two regular
 * expressions whose last step was the anchored trim `/^-+|-+$/g`, the shape
 * that backtracks in quadratic time on a long run of `-` (CodeQL
 * js/polynomial-redos #187, #188). This walks the label once with no regular
 * expression, so it is linear for any input. Pinned by
 * scripts/__tests__/kebab.test.ts (old-vs-new equality, cost, one home).
 *
 * Internal: not exported from the package barrel.
 *
 * @param input - The label to slug; `undefined` or empty gives `''`.
 * @returns The slug: word runs of the lower-cased label joined by `-`.
 */
export function kebab(input: string | undefined): string {
  if (!input) return ''
  const lowered = input.toLowerCase()
  const length = lowered.length
  let slug = ''
  let index = 0
  while (index < length) {
    while (index < length && !isWordCode(lowered.charCodeAt(index))) index++
    const start = index
    while (index < length && isWordCode(lowered.charCodeAt(index))) index++
    if (index > start) {
      slug += (slug ? '-' : '') + lowered.slice(start, index)
    }
  }
  return slug
}

/**
 * Whether a UTF-16 code unit is in `[A-Za-z0-9_]`, the class `\w` matches
 * without the `u` flag.
 *
 * @param code - A code unit from `charCodeAt`.
 * @returns True for an ASCII letter, digit or underscore.
 */
function isWordCode(code: number): boolean {
  return (
    (code >= 97 && code <= 122) ||
    (code >= 65 && code <= 90) ||
    (code >= 48 && code <= 57) ||
    code === 95
  )
}
