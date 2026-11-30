/**
 * The one home for making a value literal inside a RegExp pattern.
 *
 * `new RegExp(`\\b${name}\\b`)` reads `name` as pattern syntax: a `.` matches
 * any character, a `+` repeats the one before it, a `$` anchors, and a `(`
 * with no partner throws. A value meant literally goes through escapeRegExp;
 * a value meant as pattern syntax is a regex's `.source` or a constant pattern
 * string. scripts/lint-regexp-escape.ts reds any other interpolation.
 *
 * The class (CodeQL code scanning, goobs-frontend alerts #186, #200, #202):
 * scripts interpolated a folder name raw, or escaped by hand only the
 * characters the author thought of (`$` alone; `(`, `'`, `)` and `.`), and four
 * more files kept their own copy of this function.
 *
 * Every pattern metacharacter is escaped, the backslash included: a set that
 * leaves one out is CodeQL's js/incomplete-sanitization. `-` is special only
 * inside a `[...]` class and is left alone, so never interpolate a value into a
 * character class.
 */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
