/**
 * A value interpolated into a RegExp pattern is matched literally.
 *
 * CodeQL code scanning (goobs-frontend alerts #186, #200, #202) found scripts
 * building a pattern from a value with no escaping (test-impact-map's component
 * folder name) or with a hand-picked partial escape (`$` alone in
 * form-error-not-associated; `(`, `'`, `)` and `.` in
 * lint-meeting-affordance-gate). A name holding another metacharacter then
 * matched other text, matched nothing, or threw. The one home is escapeRegExp
 * in scripts/lib/escape-regexp.ts; scripts/lint-regexp-escape.ts walls the
 * rest of the class.
 */
import { describe, expect, test } from 'bun:test'
import formErrorNotAssociated from '../a11y-lints/form-error-not-associated'
import { escapeRegExp } from '../lib/escape-regexp'
import { definesAction } from '../lint-meeting-affordance-gate'
import { namesComponent } from '../test-impact-map'

const METACHARACTERS = [
  '.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\', '/',
]

/** Strings an unescaped pattern built from `value` could match instead of it. */
function nearMisses(value: string, ch: string): string[] {
  return ['', 'a', 'b', 'ab', 'aab', 'abb', 'axb', 'a\nb', ch, `a${ch}${ch}b`, `${value}${value}`].filter(
    candidate => candidate !== value
  )
}

describe('escapeRegExp', () => {
  for (const ch of METACHARACTERS) {
    for (const value of [ch, `a${ch}b`, `${ch}${ch}`]) {
      test(`${JSON.stringify(value)} matches itself and only itself`, () => {
        const exact = new RegExp(`^${escapeRegExp(value)}$`)
        expect(exact.test(value)).toBe(true)
        for (const other of nearMisses(value, ch)) expect(exact.test(other)).toBe(false)
        // The escapes are valid under the `u` flag too.
        expect(new RegExp(`^${escapeRegExp(value)}$`, 'u').test(value)).toBe(true)
        // Unanchored, it finds the value inside other text, whole.
        expect(new RegExp(escapeRegExp(value)).exec(`x${value}y`)?.[0]).toBe(value)
      })
    }
  }

  test('every metacharacter at once is one literal', () => {
    const all = METACHARACTERS.join('')
    expect(new RegExp(`^${escapeRegExp(all)}$`).test(all)).toBe(true)
    expect(new RegExp(escapeRegExp(all)).exec(`<<${all}>>`)?.[0]).toBe(all)
  })

  test('a value with no metacharacter is unchanged', () => {
    expect(escapeRegExp('plain_Word-1 two')).toBe('plain_Word-1 two')
  })
})

describe('test-impact-map matches a component folder name literally (alert #186)', () => {
  test('a plain name still matches as a whole word', () => {
    expect(namesComponent("import { Button } from '../Button'", 'Button')).toBe(true)
    expect(namesComponent("import { IconButton } from '../IconButton'", 'Button')).toBe(false)
  })

  test('a `.` in the name is no wildcard', () => {
    expect(namesComponent("import { FooXBar } from './FooXBar'", 'Foo.Bar')).toBe(false)
    expect(namesComponent('<Foo.Bar />', 'Foo.Bar')).toBe(true)
  })

  test('a `+` in the name repeats nothing', () => {
    expect(namesComponent("import { FooooBar } from './FooooBar'", 'Foo+Bar')).toBe(false)
  })

  test('a `$` in the name is no anchor', () => {
    expect(namesComponent("import { Ba$e } from './Ba$e'", 'Ba$e')).toBe(true)
  })

  test('a name that is not a valid pattern does not throw', () => {
    expect(() => namesComponent("import { Cpp } from './Cpp'", 'C++')).not.toThrow()
    expect(namesComponent("import { Card1 } from './Card1'", 'Card(1)')).toBe(false)
  })
})

describe('lint-meeting-affordance-gate matches an action name literally (alert #202)', () => {
  test('the real actions keep their definition skip', () => {
    expect(definesAction('const handleScheduleMeeting = () => {}', 'handleScheduleMeeting')).toBe(true)
    expect(definesAction("function setSchedulingView('form')", "setSchedulingView('form')")).toBe(true)
    expect(
      definesAction('<button onClick={() => handleScheduleMeeting()} />', 'handleScheduleMeeting')
    ).toBe(false)
  })

  test('a `$` in the action is no anchor', () => {
    expect(definesAction('const handle$Meeting = () => {}', 'handle$Meeting')).toBe(true)
  })

  test('a `+` or `[...]` in the action matches nothing else', () => {
    expect(definesAction('const handleeeMeeting = () => {}', 'handle+Meeting')).toBe(false)
    expect(definesAction('const items0 = 1', 'items[0]')).toBe(false)
  })
})

describe('form-error-not-associated resolves a merge variable literally (alert #200)', () => {
  const check = (text: string) =>
    formErrorNotAssociated.check([{ path: 'fixture.tsx', text }])

  test('a `$` in the variable name still finds its const initializer', () => {
    expect(
      check(
        "const describedBy$ = [hintId, inputAriaProps['aria-describedby']].filter(Boolean).join(' ')\n" +
          'export const Y = () => <input {...inputAriaProps} aria-describedby={describedBy$} />'
      )
    ).toEqual([])
  })

  test('a `$` variable that does not merge the bag is still a clobber', () => {
    // The const sits below the tag: the lint reads 400 characters from the
    // const on, which must not reach the tag's own `inputAriaProps`.
    expect(
      check(
        'export const Y = () => <input {...inputAriaProps} aria-describedby={describedBy$} />\n' +
          'const describedBy$ = hintId'
      )
    ).toHaveLength(1)
  })

  test('a different const with a similar name is not the variable', () => {
    expect(
      check(
        "const describedByX = [inputAriaProps['aria-describedby']].join(' ')\n" +
          'export const Y = () => <input {...inputAriaProps} aria-describedby={describedBy$} />'
      )
    ).toHaveLength(1)
  })
})
