/**
 * Running times read out of a CSS `transition` value: the one home for Fade,
 * Slide and Zoom, which each used to carry their own copy of this parser.
 *
 * Every function here makes a single pass over its input. The copies this
 * replaces ran an unanchored regex whose two digit quantifiers sat side by
 * side, so a caller-supplied `transition` holding a long run of digits with no
 * unit made it backtrack in cubic time (4,000 digits took 16 seconds; CodeQL
 * js/polynomial-redos). Words are now cut out by a character loop, and each
 * word is tested against an anchored pattern in which every part begins with
 * its own character, so no input can make it backtrack more than linearly.
 * scripts/__tests__/transition-time.test.ts pins the behaviour and the cost.
 */

/**
 * One CSS `<time>` word, case-insensitive: a CSS `<number>` (an optional sign,
 * digits with an optional fraction or a bare fraction, an optional exponent)
 * followed by an `ms` or `s` unit. Anchored at both ends: `300msfoo`,
 * `--fade-300ms` and `x300ms` are names, not times.
 */
const TIME_WORD = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(m?s)$/i

/** Character codes that end a word: CSS whitespace, parentheses, a comma. */
const WORD_BREAKS = new Set([
  0x09, // tab
  0x0a, // line feed
  0x0c, // form feed
  0x0d, // carriage return
  0x20, // space
  0x28, // (
  0x29, // )
  0x2c, // ,
])

/**
 * A number past the double range parses as Infinity, which would be written
 * out as the invalid `Infinityms`. Browsers clamp such a time to their own
 * maximum, so clamp to the largest finite number: like everything here, this
 * errs on the long side.
 *
 * @param value - Any number parsed from a time, possibly infinite.
 * @returns `value`, held within the finite range.
 */
function clampFinite(value: number): number {
  return Math.max(-Number.MAX_VALUE, Math.min(Number.MAX_VALUE, value))
}

/**
 * The milliseconds in one `<time>` word.
 *
 * @param word - One whitespace-, parenthesis- and comma-free word.
 * @returns The time in milliseconds, or `undefined` when `word` is not a time.
 */
function timeWordMs(word: string): number | undefined {
  const match = TIME_WORD.exec(word)
  if (!match) return undefined
  // Both groups are required by the pattern, so a match always carries them.
  const [, number, unit] = match
  if (number === undefined || unit === undefined) return undefined
  const value = Number(number)
  return clampFinite(unit.length === 2 ? value : value * 1000)
}

/**
 * Splits a comma-separated CSS list at its top-level commas only. A comma
 * inside a function's parentheses (`cubic-bezier(0.4, 0, 0.2, 1)`,
 * `steps(4, end)`, `var(--x, 1s)`) belongs to that function, not to the list.
 * A stray closing parenthesis never drives the depth below zero.
 *
 * @param value - A comma-separated CSS value, such as a `transition` shorthand.
 * @returns The list's items, untrimmed, in order (one item for a list with no comma).
 */
export function splitTopLevelCommas(value: string): string[] {
  const segments: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code === 0x28) {
      depth++
    } else if (code === 0x29) {
      depth = Math.max(0, depth - 1)
    } else if (code === 0x2c && depth === 0) {
      segments.push(value.slice(start, index))
      start = index + 1
    }
  }
  segments.push(value.slice(start))
  return segments
}

/**
 * Every CSS `<time>` in `text`, in order, in milliseconds, signed. A time must
 * be a whole word: words end at whitespace, parentheses and commas, so the
 * times inside `calc(600ms + 150ms)` or `var(--x, 1s)` count, while digits
 * inside a name do not.
 *
 * @param text - Any CSS value text, such as one `transition` segment or a
 *   computed `transition-delay`.
 * @returns The times found, in milliseconds (empty when there are none).
 */
export function cssTimesMs(text: string): number[] {
  const times: number[] = []
  let start = 0
  for (let index = 0; index <= text.length; index++) {
    if (index < text.length && !WORD_BREAKS.has(text.charCodeAt(index))) {
      continue
    }
    if (index > start) {
      const ms = timeWordMs(text.slice(start, index))
      if (ms !== undefined) times.push(ms)
    }
    start = index + 1
  }
  return times
}

/**
 * Best-effort extraction of a CSS `transition` shorthand's longest running
 * time — duration + delay, summed per comma-separated segment — in
 * milliseconds.
 *
 * Fade, Slide and Zoom defer their `visibility: hidden` swap (which drops the
 * hidden content from the accessibility tree and tab order) until the exit
 * animation visually completes. When a caller supplies the full `transition`
 * shorthand, the real running time lives only inside that string, so each
 * component feeds this result back into its duration token to keep the
 * deferral in step with the real animation.
 *
 * Errs LONG on purpose (sums duration + delay, takes the max across segments):
 * deferring the a11y-tree drop slightly past the animation is harmless,
 * dropping it early is the actual defect. Negative times are ignored for the
 * same reason: a negative delay would shorten the sum and risk an early drop.
 *
 * @param transition - A CSS `transition` shorthand, e.g. `opacity 300ms ease 100ms, transform 1s`.
 * @returns The longest segment's duration + delay in ms, or `undefined` when no
 *   segment holds a non-negative `<time>` (the caller then falls back to its
 *   `timeout` / `transitionDuration` value or the CSS token default).
 */
export function transitionRuntimeMs(transition: string): number | undefined {
  let max: number | undefined
  for (const segment of splitTopLevelCommas(transition)) {
    const times = cssTimesMs(segment).filter(ms => ms >= 0)
    if (times.length === 0) continue
    // Per the shorthand grammar the first <time> is the duration and the
    // second (if any) the delay; sum them so the deferral spans both.
    const totalMs = clampFinite(
      times.slice(0, 2).reduce((sum, ms) => sum + ms, 0)
    )
    if (max === undefined || totalMs > max) max = totalMs
  }
  return max
}
