/**
 * The kebab-case slug behind a component's fallback test selector, pinned.
 *
 * Tabs (`data-tab-id`, and the `tab-` / `tabpanel-` ids built from it) and
 * FilterSection (`data-field` on its dropdowns, toggles, date ranges and
 * clusters) fall back to a slug of a visible label when the caller passes no
 * explicit id. Each used to carry its own copy of the helper, a chain whose
 * last step was the anchored trim `/^-+|-+$/g`: CodeQL js/polynomial-redos
 * #187 (Tabs) and #188 (FilterSection). Run on its own, that trim is
 * quadratic on a long run of `-` that does not reach the end of the string
 * (measured: 10,000 dashes 38 ms, 20,000 dashes 141 ms, 40,000 dashes
 * 555 ms). Inside the old chain the step before it had already collapsed
 * every run of separators to one `-`, so the chain as a whole stayed fast; the
 * shape was one edit away from being reachable. The slug now has one home,
 * `src/utils/kebab.ts`, a single pass with no regular expression.
 *
 * This file pins the OUTPUT (an old-vs-new equality table and a seeded fuzz
 * against a frozen copy of the old chain: tests and consumers select on these
 * slugs, so not one may change), the COST (100,000-character adversarial
 * labels slug in well under 100 ms), and the WIRING (both callers import the
 * one home; no copy and no anchored-dash-trim regex is left in src/).
 *
 * Run: bun test ./scripts/__tests__/kebab.test.ts
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { kebab } from '../../src/utils/kebab'

const root = join(import.meta.dir, '..', '..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')

/**
 * The helper exactly as Tabs (`kebabFallback`) and FilterSection (`kebab`)
 * carried it before the move. The two copies were the same chain; Tabs also
 * returned '' for `undefined`, which FilterSection never received (its
 * parameter was `string`). Frozen here as the reference the new home must
 * match character for character. Inputs here are literals and a seeded
 * generator, never untrusted data.
 */
function oldKebab(input: string | undefined): string {
  if (!input) return ''
  return input
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^\w]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const ch = (code: number) => String.fromCharCode(code)

describe('kebab: the same slug the old helper produced', () => {
  const table: Array<[string | undefined, string]> = [
    ['Order History', 'order-history'],
    ['orderHistory', 'orderhistory'],
    ['PascalCaseLabel', 'pascalcaselabel'],
    ['  spaced   out  ', 'spaced-out'],
    ['Q3 / Q4 (draft)', 'q3-q4-draft'],
    ['--leading and trailing--', 'leading-and-trailing'],
    ['-', ''],
    ['a-b', 'a-b'],
    ['a--b', 'a-b'],
    ['a - b', 'a-b'],
    ['__under_score__', '__under_score__'],
    ['snake_case and kebab-case', 'snake_case-and-kebab-case'],
    ['Date: 2024-01-31', 'date-2024-01-31'],
    ['123', '123'],
    ['2024-Q1', '2024-q1'],
    ['$9.99', '9-99'],
    ['Café Menü', 'caf-men'],
    ['İstanbul', 'i-stanbul'],
    [`${ch(0x212a)}elvin`, 'kelvin'],
    ['日本語', ''],
    ['Tab 日本語 one', 'tab-one'],
    [`${ch(0xd83d)}${ch(0xde00)} Emoji ${ch(0xd83d)}${ch(0xde00)}`, 'emoji'],
    [`${ch(0xd83d)} lone surrogate`, 'lone-surrogate'],
    [`${ch(0xa0)}nbsp${ch(0xa0)}`, 'nbsp'],
    [`${ch(0xfeff)}bom`, 'bom'],
    [`${ch(0x2028)}line${ch(0x2029)}sep${ch(0x2028)}`, 'line-sep'],
    ['a\tb\nc\rd', 'a-b-c-d'],
    ['!!!', ''],
    ['   ', ''],
    ['', ''],
    [undefined, ''],
  ]
  for (const [input, expected] of table) {
    test(`${JSON.stringify(input)} -> ${JSON.stringify(expected)}`, () => {
      expect(oldKebab(input)).toBe(expected)
      expect(kebab(input)).toBe(expected)
    })
  }

  test('matches the old chain on 20,000 seeded random labels', () => {
    const alphabet = [
      'a', 'z', 'A', 'Z', 'm', 'Q', '0', '9', '5', '_', '-', ' ', '  ',
      '\t', '\n', '.', '/', '(', ')', ':', '!', '#', '&', "'", '"', 'é',
      'Ü', 'ß', 'İ', 'ı', 'ﬃ', '日', ch(0x212a), ch(0xa0), ch(0xfeff),
      ch(0x2028), ch(0x2029), ch(0xd83d), ch(0xde00), ch(0x0307),
    ]
    let seed = 0x2f6b1c3d
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed
    }
    const mismatches: Array<[string, string, string]> = []
    for (let n = 0; n < 20000; n++) {
      const length = next() % 24
      let label = ''
      for (let k = 0; k < length; k++) label += alphabet[next() % alphabet.length]
      const before = oldKebab(label)
      const after = kebab(label)
      if (before !== after) mismatches.push([label, before, after])
    }
    expect(mismatches).toEqual([])
  })
})

describe('kebab: linear on adversarial labels', () => {
  const hostile: Array<[string, string]> = [
    ["'-'.repeat(100000) + 'x'", '-'.repeat(100000) + 'x'],
    ["'a' + '-'.repeat(100000) + 'a'", 'a' + '-'.repeat(100000) + 'a'],
    ["'a'.repeat(50000) + '!'.repeat(50000)", 'a'.repeat(50000) + '!'.repeat(50000)],
    ["'a-'.repeat(50000) + '!'", 'a-'.repeat(50000) + '!'],
    ["' '.repeat(100000)", ' '.repeat(100000)],
    ["'!a'.repeat(50000)", '!a'.repeat(50000)],
  ]
  for (const [label, input] of hostile) {
    test(`${label} slugs in under 100 ms, same output as the old chain`, () => {
      const started = performance.now()
      const slug = kebab(input)
      const elapsed = performance.now() - started
      expect(elapsed).toBeLessThan(100)
      expect(slug).toBe(oldKebab(input))
    })
  }
})

describe('kebab: one home', () => {
  const callers: Array<[string, string]> = [
    ['src/components/Tabs/index.tsx', '../../utils/kebab'],
    ['src/components/Filter/Section/index.tsx', '../../../utils/kebab'],
  ]
  for (const [file, specifier] of callers) {
    test(`${file} imports the slug from the one home`, () => {
      const source = read(file)
      expect(source).toContain(`import { kebab } from '${specifier}'`)
      expect(source).not.toMatch(/function\s+kebab(Fallback)?\s*\(/)
    })
  }

  test('no copy of the slug chain or its anchored dash trim is left in src/', () => {
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else if (/\.(ts|tsx)$/.test(name)) {
          const rel = relative(root, full).replace(/\\/g, '/')
          if (rel === 'src/utils/kebab.ts') continue
          const source = readFileSync(full, 'utf8')
          if (
            source.includes('/^-+|-+$/') ||
            /function\s+kebab(Fallback)?\s*\(/.test(source)
          ) {
            offenders.push(rel)
          }
        }
      }
    }
    walk(join(root, 'src'))
    expect(offenders).toEqual([])
  })

  test('the home slugs in one pass with no regular expression', () => {
    const code = read('src/utils/kebab.ts')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
    expect(code).not.toMatch(/RegExp|\.(replace|replaceAll|match|matchAll|search|split)\(/)
  })
})
