/**
 * Reading the running time out of a CSS `transition` value, pinned.
 *
 * Fade, Slide and Zoom keep content in the accessibility tree and tab order
 * until their exit animation ends, and when a caller passes a full `transition`
 * shorthand the only place that time lives is inside the string. Each component
 * used to carry its own copy of the parser, built on an unanchored regex whose
 * two digit quantifiers sat side by side: a long run of digits with no unit
 * made it backtrack in cubic time (1,000 digits took 0.28 s, 2,000 took 2.2 s,
 * 4,000 took 16 s; CodeQL js/polynomial-redos #191, #192, #194). The parser now
 * has one home, `src/utils/transitionTime.ts`, which scans in linear time.
 *
 * This file pins the DECISION (the truth table, including where the new parser
 * deliberately differs from the old one), the COST (a 100,000-character input
 * parses in well under 100 ms), and the WIRING (every caller imports the one
 * home and no copy of the old regex is left in src/).
 *
 * Run: bun test ./scripts/__tests__/transition-time.test.ts
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import {
  cssTimesMs,
  splitTopLevelCommas,
  transitionRuntimeMs,
} from '../../src/utils/transitionTime'

const root = join(import.meta.dir, '..', '..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')

describe('transitionRuntimeMs — what the old parser already got right', () => {
  const kept: Array<[string, number | undefined]> = [
    ['', undefined],
    ['none', undefined],
    ['opacity', undefined],
    ['opacity var(--fade)', undefined],
    ['all 0s', 0],
    ['opacity 300ms', 300],
    ['opacity 0.3s', 300],
    ['opacity .5s', 500],
    ['opacity 1.5s', 1500],
    ['opacity 300MS', 300],
    ['opacity 2S', 2000],
    ['opacity 300ms ease-in 100ms', 400],
    ['opacity 300ms +100ms', 400],
    ['opacity 300ms 100ms 50ms', 400],
    ['opacity 300ms, transform 1s 200ms', 1200],
    ['all 1s ease 2s, opacity 300ms', 3000],
    ['opacity 300ms steps(4)', 300],
    ['opacity 300ms steps(4, end)', 300],
    ['transform 300ms cubic-bezier(0.4, 0, 0.2, 1)', 300],
    ['opacity var(--d, 300ms)', 300],
    ['opacity calc(100ms + 200ms)', 300],
    ['opacity 300msfoo', undefined],
  ]
  for (const [transition, expected] of kept) {
    test(`${JSON.stringify(transition)} -> ${String(expected)}`, () => {
      expect(transitionRuntimeMs(transition)).toBe(expected)
    })
  }
})

describe('transitionRuntimeMs — where the old parser was wrong', () => {
  test('a delay after cubic-bezier(...) counts: the commas inside the function do not split the list', () => {
    // Old: split on every comma, so the delay landed in its own fragment and
    // the result was 300 — short, which drops content from the a11y tree early.
    expect(
      transitionRuntimeMs('transform 300ms cubic-bezier(0.4, 0, 0.2, 1) 100ms')
    ).toBe(400)
    expect(
      transitionRuntimeMs(
        'transform 300ms cubic-bezier(0.4, 0, 0.2, 1) 100ms, opacity 50ms'
      )
    ).toBe(400)
  })

  test('a negative delay is ignored, as the code always said (old: read -100ms as +100ms)', () => {
    expect(transitionRuntimeMs('opacity 300ms -100ms')).toBe(300)
    expect(transitionRuntimeMs('opacity 300ms ease -0.1s')).toBe(300)
    // A segment whose only time is negative has no usable time at all, so the
    // caller falls back to timeout / transitionDuration / the CSS default.
    expect(transitionRuntimeMs('opacity -100ms')).toBeUndefined()
  })

  test('digits inside a name are not a time (old: read 300ms out of var(--fade-300ms))', () => {
    expect(transitionRuntimeMs('opacity var(--fade-300ms)')).toBeUndefined()
    expect(transitionRuntimeMs('opacity x300ms')).toBeUndefined()
    expect(transitionRuntimeMs('opacity 300ms-x')).toBeUndefined()
  })

  test('an exponent is part of the number (old: read 1e3ms as 3ms)', () => {
    expect(transitionRuntimeMs('opacity 1e3ms')).toBe(1000)
    expect(transitionRuntimeMs('opacity 1.5E-1s')).toBe(150)
  })

  test('a time past the number range clamps to the largest number, never "Infinityms" (old: read 1e999s as 999s)', () => {
    // Browsers clamp such a time to their own maximum, so the animation runs
    // on; clamping keeps the deferral long and the CSS value valid.
    expect(transitionRuntimeMs('opacity 1e999s')).toBe(Number.MAX_VALUE)
    expect(transitionRuntimeMs('opacity 1e999s, transform 200ms')).toBe(
      Number.MAX_VALUE
    )
    expect(transitionRuntimeMs('opacity 1e308s 1e308s')).toBe(Number.MAX_VALUE)
    expect(`${transitionRuntimeMs('opacity 1e999s')}ms`).not.toContain(
      'Infinity'
    )
    expect(cssTimesMs('-1e999s')).toEqual([-Number.MAX_VALUE])
  })
})

describe('the shared primitives', () => {
  test('cssTimesMs reads every <time> word, signed, in milliseconds', () => {
    expect(cssTimesMs('opacity 300ms ease 1.5s')).toEqual([300, 1500])
    expect(cssTimesMs('-100ms +200ms .5s 1e3ms 0S')).toEqual([
      -100, 200, 500, 1000, 0,
    ])
    expect(cssTimesMs('calc(600ms + 150ms)')).toEqual([600, 150])
    expect(cssTimesMs('150ms,750ms')).toEqual([150, 750])
  })

  test('cssTimesMs skips anything that is not a whole <time> word', () => {
    expect(
      cssTimesMs('300msfoo a300ms --x-1s 5px 300 1.s 1..2s ms s . - +')
    ).toEqual([])
  })

  test('splitTopLevelCommas splits only at commas outside parentheses', () => {
    expect(
      splitTopLevelCommas('a 1s cubic-bezier(0, 0, 1, 1), b 2s steps(2, end)')
    ).toEqual(['a 1s cubic-bezier(0, 0, 1, 1)', ' b 2s steps(2, end)'])
    expect(splitTopLevelCommas('')).toEqual([''])
    expect(splitTopLevelCommas('a,b,')).toEqual(['a', 'b', ''])
    // A stray closing parenthesis never drives the depth negative.
    expect(splitTopLevelCommas('a), b')).toEqual(['a)', ' b'])
  })
})

describe('cost: hostile input parses in linear time', () => {
  const hostile: Array<[string, string]> = [
    ['100,000 digits, no unit', '1'.repeat(100_000)],
    ['100,000 digits then a letter', `${'1'.repeat(100_000)}x`],
    ['100,000 digits then "m"', `${'1'.repeat(100_000)}m`],
    ['digits and dots', '1.'.repeat(50_000)],
    ['a leading dot and digits', `.${'1'.repeat(100_000)}`],
    ['a signed digit run', `-${'1'.repeat(100_000)}e`],
    ['an exponent run', `1e${'1'.repeat(100_000)}`],
    ['nested parentheses', `${'('.repeat(50_000)}1s${')'.repeat(50_000)}`],
    ['many short words', '1 '.repeat(50_000)],
    ['many commas', '1s,'.repeat(33_000)],
  ]
  for (const [name, input] of hostile) {
    test(`${name} (${input.length} chars) parses in well under 100 ms`, () => {
      const started = performance.now()
      transitionRuntimeMs(input)
      cssTimesMs(input)
      const elapsed = performance.now() - started
      expect(elapsed).toBeLessThan(100)
    })
  }

  test('a real 100,000-digit time still parses to its value', () => {
    expect(transitionRuntimeMs(`opacity ${'0'.repeat(100_000)}1ms`)).toBe(1)
  })
})

describe('wiring: one home, no forks', () => {
  const home = "from '../../utils/transitionTime'"

  for (const component of ['Fade', 'Slide', 'Zoom']) {
    test(`${component} reads transition times through the shared home`, () => {
      const source = read(`src/components/${component}/index.tsx`)
      expect(source).toContain(home)
      expect(source).toMatch(/\btransitionRuntimeMs\(styles\.transition\)/)
      expect(source).not.toMatch(/function\s+transitionRuntimeMs\b/)
    })
  }

  test("Slide's story reads computed delays through the shared home", () => {
    const source = read('src/components/Slide/Slide.stories.tsx')
    expect(source).toContain(home)
    expect(source).toMatch(/\bcssTimesMs\(/)
  })

  test('no file in src/ keeps a copy of the old digit-run regex', () => {
    // The old pattern's signature: two digit quantifiers around an optional
    // dot, `\d*\.?\d+`, the shape that backtracks on a long digit run.
    const forkSignature = '\\d*\\.?\\d+'
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry)
        if (statSync(path).isDirectory()) {
          walk(path)
        } else if (/\.(?:ts|tsx)$/.test(entry)) {
          if (readFileSync(path, 'utf8').includes(forkSignature)) {
            offenders.push(relative(root, path))
          }
        }
      }
    }
    walk(join(root, 'src'))
    expect(offenders).toEqual([])
  })
})
