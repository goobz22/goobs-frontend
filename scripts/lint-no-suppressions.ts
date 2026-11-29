/**
 * No lint or type suppressions, anywhere in authored code.
 *
 * A suppression comment (an eslint/oxlint/stylelint disable, a biome ignore, or
 * a TypeScript ignore / expect-error / nocheck) hides a finding instead of
 * fixing it. The fix belongs in the code (or, for a deliberate house decision,
 * in the tool's config with its written reason, where it is visible). This
 * guard reds on any such directive in src/, scripts/, .storybook/,
 * .design-sync/, fonts/ and the repo-root config files (every
 * .ts/.tsx/.js/.jsx/.mjs/.cjs/.css file), and on a bulk-suppression file at
 * the repo root (oxlint, the JS/TS linter here, and stylelint each apply theirs
 * automatically once `--suppress-all` writes it; the ESLint name is checked
 * too), printing file:line and the directive,
 * and always printing the files-scanned denominator. Matching ignores case:
 * TypeScript honours an upper- or mixed-case nocheck pragma as readily as the
 * lowercase spelling.
 *
 * The directive spellings are assembled from fragments below so this file
 * never contains one itself (no carve-out for the guard).
 *
 * Usage: bun scripts/lint-no-suppressions.ts [--selftest]
 */
import assert from 'node:assert/strict'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const SCAN_ROOTS = ['src', 'scripts', '.storybook', '.design-sync', 'fonts']
const SKIP_DIRS = new Set(['node_modules', 'dist', 'storybook-static', '.next'])
const EXTENSIONS = /\.(?:tsx?|jsx?|mjs|cjs|css)$/
export const BULK_SUPPRESSION_FILES = ['oxlint', 'stylelint', 'eslint'].map(
  tool => `${tool}-${'suppressions'}.json`
)

/** The bulk-suppression files present at `root`. */
export function findBulkSuppressionFiles(root: string): string[] {
  return BULK_SUPPRESSION_FILES.filter(name => existsSync(join(root, name)))
}

const DIRECTIVES: Array<{ name: string; pattern: RegExp }> = [
  ...['eslint', 'oxlint', 'stylelint'].map(tool => ({
    name: `${tool}-disable`,
    pattern: new RegExp(`\\b${tool}-${'disable'}\\b`, 'i'),
  })),
  {
    name: `biome-${'ignore'}`,
    pattern: new RegExp(`\\bbiome-${'ignore'}\\b`, 'i'),
  },
  ...['ignore', 'expect-error', 'nocheck'].map(kind => ({
    name: `@ts-${kind}`,
    pattern: new RegExp(`@ts-${kind}\\b`, 'i'),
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
    `// ${ts('nocheck').toUpperCase()}`,
    `// @Ts-${'No'}${'Check'}`,
    `/* ${d('ESLint')} */`,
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

  // Every bulk-suppression file is caught when planted at a root, and an
  // unrelated JSON file is not.
  const scratch = mkdtempSync(join(tmpdir(), 'lint-no-suppressions-'))
  try {
    assert.deepEqual(findBulkSuppressionFiles(scratch), [])
    writeFileSync(join(scratch, 'package.json'), '{}')
    for (const name of BULK_SUPPRESSION_FILES) {
      writeFileSync(join(scratch, name), '{}')
    }
    assert.deepEqual(
      findBulkSuppressionFiles(scratch).sort(),
      [...BULK_SUPPRESSION_FILES].sort()
    )
    assert.ok(
      BULK_SUPPRESSION_FILES.includes(`oxlint-${'suppressions'}.json`),
      'the JS/TS linter this repo runs (oxlint) must be covered'
    )
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
  console.log(
    `lint-no-suppressions selftest: ${planted.length} planted directives and ${BULK_SUPPRESSION_FILES.length} planted bulk-suppression files detected; clean input passes`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const rootFiles = readdirSync(ROOT, { withFileTypes: true })
      .filter(entry => entry.isFile() && EXTENSIONS.test(entry.name))
      .map(entry => join(ROOT, entry.name))
    const files = [
      ...rootFiles,
      ...SCAN_ROOTS.flatMap(root => listFiles(join(ROOT, root))),
    ]
    let count = 0
    for (const name of findBulkSuppressionFiles(ROOT)) {
      console.error(
        `${name}: bulk-suppression file — delete it and fix the findings it hides`
      )
      count++
    }
    for (const file of files) {
      for (const f of findSuppressions(readFileSync(file, 'utf8'))) {
        console.error(
          `${relative(ROOT, file).replaceAll('\\', '/')}:${f.line}: ${f.directive} — fix the code instead: ${f.text}`
        )
        count++
      }
    }
    console.log(
      `lint-no-suppressions: ${count} suppressions across ${files.length} files (repo root, ${SCAN_ROOTS.join(', ')}) + ${BULK_SUPPRESSION_FILES.length} bulk-suppression file names`
    )
    process.exitCode = count ? 1 : 0
  }
}
