/**
 * The browser floor the README and the build claim covers the CSS that ships.
 *
 * Both named Firefox 113 and called color-mix() the newest CSS relied on, but
 * the Switch's keyboard focus ring uses :has(), which Firefox has from 121:
 * on 113-120 the ring was missing (code review round 29 of
 * goobs-frontend#87). Each feature below is looked for in the source
 * stylesheets, and the floor must reach the version that has it.
 */
import { expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

type Floor = { chrome: number; edge: number; firefox: number; safari: number }
/** First versions with each feature (MDN browser-compat data). */
const FEATURES: Array<{ name: string; pattern: RegExp; floor: Floor }> = [
  {
    name: 'color-mix()',
    pattern: /color-mix\(/,
    floor: { chrome: 111, edge: 111, firefox: 113, safari: 16.2 },
  },
  {
    name: ':has()',
    pattern: /:has\(/,
    floor: { chrome: 105, edge: 105, firefox: 121, safari: 15.4 },
  },
  {
    name: '@container',
    pattern: /@container\b/,
    floor: { chrome: 105, edge: 105, firefox: 110, safari: 16 },
  },
]

/** The features used by `css` that `floor` does not reach, per browser. */
function unmet(css: string, floor: Floor): string[] {
  return FEATURES.filter(feature => feature.pattern.test(css)).flatMap(feature =>
    (Object.keys(feature.floor) as Array<keyof Floor>)
      .filter(browser => floor[browser] < feature.floor[browser])
      .map(browser => `${feature.name} needs ${browser} ${feature.floor[browser]}`)
  )
}

const sheets = execFileSync('git', ['ls-files', '-z', '--', 'src/*.css'], {
  cwd: ROOT,
  encoding: 'utf8',
})
  .split('\0')
  .filter(Boolean)
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const css = sheets.map(path => withoutComments(read(path))).join('\n')

const version = (text: string, pattern: RegExp) => {
  const found = pattern.exec(text)?.[1]
  if (found === undefined) throw new Error(`no version for ${pattern}`)
  return Number(found)
}

test('the detector sees a floor that is too low, and passes one that is enough', () => {
  const low: Floor = { chrome: 111, edge: 111, firefox: 113, safari: 16.2 }
  expect(unmet('.a:has(b) { color: red }', low)).toEqual([':has() needs firefox 121'])
  expect(unmet('.a:has(b) { color: red }', { ...low, firefox: 121 })).toEqual([])
  expect(unmet('.a { color: red }', { chrome: 1, edge: 1, firefox: 1, safari: 1 })).toEqual([])
})

test('the stylesheets are scanned, and each listed feature is one they use', () => {
  expect(sheets.length).toBeGreaterThan(50)
  expect(FEATURES.filter(feature => !feature.pattern.test(css)).map(f => f.name)).toEqual([])
})

test("the build's cssTarget reaches every feature the stylesheets use", () => {
  const target = /cssTarget: \[([^\]]*)\]/.exec(read('vite.config.ts'))?.[1] ?? ''
  expect(
    unmet(css, {
      chrome: version(target, /'chrome([\d.]+)'/),
      edge: version(target, /'edge([\d.]+)'/),
      firefox: version(target, /'firefox([\d.]+)'/),
      safari: version(target, /'safari([\d.]+)'/),
    })
  ).toEqual([])
})

test("the README's browser support reaches every feature the stylesheets use", () => {
  const section = /### Browser support([\s\S]*?)\n###? /.exec(read('README.md'))?.[1] ?? ''
  const chrome = version(section, /Chrome and Edge ([\d.]+)\+/)
  expect(
    unmet(css, {
      chrome,
      edge: chrome,
      firefox: version(section, /Firefox ([\d.]+)\+/),
      safari: version(section, /Safari ([\d.]+)\+/),
    })
  ).toEqual([])
})
