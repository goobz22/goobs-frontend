#!/usr/bin/env bun
/**
 * lint-package-exports — npm package-integrity gate (run AFTER `bun run build`;
 * wired into prepublishOnly, not lint:all, because it verifies dist/).
 *
 * A library's package.json is a CONTRACT: every path in `exports`/`main`/
 * `module`/`types` must exist in the tarball or consumers fail at install/
 * import time with errors CI here never sees (the enterprise publint/ATTW
 * category, dependency-free version). Also asserts the peer-dependency and
 * sideEffects declarations that keep consumers' bundlers correct.
 *
 * Also: the shipped stylesheet has no Media Queries Level 4 range prelude
 * (`@media (width<=768px)`). Safari < 16.4 drops such a block whole, and the
 * source being prefix-form is not enough: lightningcss, Vite's CSS minifier,
 * rewrites `(max-width: 768px)` into the range form unless `build.cssTarget`
 * names a browser that lacks it. This checks what consumers actually get.
 *
 * Usage: bun scripts/lint-package-exports.ts   (exit 1 on any failure)
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const pkg = (await import(join(ROOT, 'package.json'))) as Record<string, unknown>

const failures: string[] = []
const checkPath = (label: string, rel: unknown) => {
  if (typeof rel !== 'string') return
  if (!existsSync(join(ROOT, rel))) failures.push(`${label} -> ${rel} does not exist`)
}

function walkExports(node: unknown, trail: string) {
  if (typeof node === 'string') return checkPath(`exports${trail}`, node)
  if (node && typeof node === 'object')
    for (const [key, value] of Object.entries(node))
      walkExports(value, `${trail}.${key}`)
}

checkPath('main', pkg.main)
checkPath('module', pkg.module)
checkPath('types', pkg.types)
walkExports(pkg.exports, '')

// Peer contract: a React library MUST declare react/react-dom as peers —
// shipping them as deps double-bundles React and crashes consumers' hooks.
const peers = (pkg.peerDependencies ?? {}) as Record<string, string>
for (const name of ['react', 'react-dom'])
  if (!peers[name]) failures.push(`peerDependencies missing '${name}'`)
const deps = (pkg.dependencies ?? {}) as Record<string, string>
for (const name of ['react', 'react-dom', 'next'])
  if (deps[name])
    failures.push(`'${name}' must be a peerDependency, not a dependency`)

// Tree-shaking contract: sideEffects must stay declared (CSS-only).
if (!Array.isArray(pkg.sideEffects))
  failures.push('sideEffects array declaration missing (tree-shaking contract)')

// Stylesheet contract: every @media prelude parses in Safari < 16.4.
/** The `@media` preludes in `css` that use range comparisons (`<`, `>`). */
function rangeMediaPreludes(css: string): string[] {
  return [...css.matchAll(/@media([^{]*)\{/g)]
    .map(m => m[1]!.trim())
    .filter(prelude => /[<>]/.test(prelude))
}
assert.deepEqual(
  rangeMediaPreludes(
    '@media (width<=768px),(pointer:coarse){a{b:c}}@media (width>=769px) and (width<=1024px){a{b:c}}' +
      '@media (max-width:768px){a{b:c}}@media (min-width:769px) and (max-width:1024px){a{b:c}}'
  ),
  ['(width<=768px),(pointer:coarse)', '(width>=769px) and (width<=1024px)'],
  'planted range preludes must be caught and prefix-form ones passed'
)
const stylesheet = join(ROOT, 'dist', 'goobs-frontend.css')
if (!existsSync(stylesheet)) {
  // The exports check above already fails on it (./styles); this says which
  // check did not run, rather than leaving it silent.
  failures.push(
    'dist/goobs-frontend.css is missing, so the @media range check did not run (build first)'
  )
} else {
  const css = readFileSync(stylesheet, 'utf8')
  const range = rangeMediaPreludes(css)
  for (const prelude of range)
    failures.push(
      `dist/goobs-frontend.css: @media ${prelude} is range syntax, dropped whole by Safari < 16.4 (set build.cssTarget, author max-/min-width)`
    )
  console.log(
    `lint-package-exports: ${range.length} range @media preludes of ${(css.match(/@media/g) ?? []).length} in dist/goobs-frontend.css`
  )
}

if (failures.length) {
  for (const f of failures) console.error(`✗ ${f}`)
  console.error(`\nlint-package-exports FAILED — ${failures.length} problem(s)`)
  process.exit(1)
}
console.log('lint-package-exports clean — exports map, peers, sideEffects all verified')
