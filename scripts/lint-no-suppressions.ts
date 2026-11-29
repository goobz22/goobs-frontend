/**
 * No lint or type suppressions, anywhere in authored code.
 *
 * A suppression comment (an eslint/oxlint/stylelint disable, a biome ignore, or
 * a TypeScript ignore / expect-error / nocheck) hides a finding instead of
 * fixing it. The fix belongs in the code (or, for a deliberate house decision,
 * in the tool's config with its written reason, where it is visible). This
 * guard reds on any such directive in src/, scripts/, .storybook/ and
 * .design-sync/ (every .ts/.tsx/.js/.jsx/.mjs/.cjs/.css file), printing
 * file:line and the directive, and always printing the files-scanned
 * denominator.
 *
 * The directive spellings are assembled from fragments below so this file
 * never contains one itself (no carve-out for the guard).
 *
 * Usage: bun scripts/lint-no-suppressions.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const SCAN_ROOTS = ['src', 'scripts', '.storybook', '.design-sync']
const SKIP_DIRS = new Set(['node_modules', 'dist', 'storybook-static', '.next'])
const EXTENSIONS = /\.(?:tsx?|jsx?|mjs|cjs|css)$/

const DIRECTIVES: Array<{ name: string; pattern: RegExp }> = [
  ...['eslint', 'oxlint', 'stylelint'].map(tool => ({
    name: `${tool}-disable`,
    pattern: new RegExp(`\\b${tool}-${'disable'}\\b`),
  })),
  { name: `biome-${'ignore'}`, pattern: new RegExp(`\\bbiome-${'ignore'}\\b`) },
  ...['ignore', 'expect-error', 'nocheck'].map(kind => ({
    name: `@ts-${kind}`,
    pattern: new RegExp(`@ts-${kind}\\b`),
  })),
]

type Finding = { line: number; directive: string; text: string }

export function findSuppressions(source: string): Finding[] {
  const findings: Finding[] = []
  source.split(/\r?\n/).forEach((text, index) => {
    for (const { name, pattern } of DIRECTIVES) {
      if (pattern.test(text))
        findings.push({ line: index + 1, directive: name, text: text.trim() })
    }
  })
  return findings
}

function listFiles(dir: string): string[] {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
  return entries.flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory())
      return SKIP_DIRS.has(entry.name) ? [] : listFiles(path)
    return EXTENSIONS.test(entry.name) ? [path] : []
  })
}

function selftest(): void {
  const d = (tool: string, rest = '') => `${tool}-${'disable'}${rest}`
  const ts = (kind: string) => `@ts-${kind}`
  const planted = [
    `// ${d('eslint', '-next-line')} react-hooks/exhaustive-deps`,
    `/* ${d('eslint')} */`,
    `const x = 1 // ${d('eslint', '-line')} no-unused-vars`,
    `{/* ${d('oxlint', '-next-line')} react/jsx-key */}`,
    `/* ${d('stylelint')} color-no-hex */`,
    `// biome-${'ignore'} lint/style: reason`,
    `// ${ts('ignore')}`,
    `  // ${ts('expect-error')} axe injected above`,
    `// ${ts('nocheck')}`,
  ]
  for (const line of planted)
    assert.equal(findSuppressions(line).length, 1, `missed: ${line}`)
  const clean = [
    'const eslintConfig = loadConfig()',
    '// The oxlint config disables nothing here.',
    '/* a disabled button keeps its tab stop */',
    "const label = 'expect an error message below'",
    'type Ignore = never',
  ].join('\n')
  assert.equal(findSuppressions(clean).length, 0)
  console.log(
    `lint-no-suppressions selftest: ${planted.length} planted directives detected; clean input passes`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const files = SCAN_ROOTS.flatMap(root => listFiles(join(ROOT, root)))
    let count = 0
    for (const file of files) {
      for (const f of findSuppressions(readFileSync(file, 'utf8'))) {
        console.error(
          `${relative(ROOT, file).replaceAll('\\', '/')}:${f.line}: ${f.directive} — fix the code instead: ${f.text}`
        )
        count++
      }
    }
    console.log(
      `lint-no-suppressions: ${count} suppressions across ${files.length} files (${SCAN_ROOTS.join(', ')})`
    )
    process.exitCode = count ? 1 : 0
  }
}
