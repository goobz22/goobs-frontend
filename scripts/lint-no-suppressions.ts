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
 * A linter CONFIG can suppress too: an override that turns a rule off for some
 * files is the same carve-out as a disable comment in each of them. So the
 * guard also reads every oxlint and stylelint config at the repo root
 * (.oxlintrc*.json/.jsonc with comments stripped, oxlint.config.*, the
 * stylelint.config.* / .stylelintrc* family and package.json's `stylelint`
 * key) and reds on any `overrides[].rules` value that disables: oxlint "off",
 * "allow" or 0 (alone or first in an array); stylelint null or false (alone or
 * first in an array). A config it cannot read (a YAML .stylelintrc) reds as
 * unverifiable. Top-level `rules` are global convention choices, not
 * suppressions, and are not checked. Hits print config:line (line where the
 * config is JSON) with the override's files and the rule.
 *
 * The directive spellings are assembled from fragments below so this file
 * never contains one itself (no carve-out for the guard).
 *
 * Usage: bun scripts/lint-no-suppressions.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { scratchDir } from './scratch'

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

// ── Linter-config carve-outs ────────────────────────────────────────────────

export type ConfigFinding =
  | {
      config: string
      line?: number
      rule: string
      value: unknown
      files: string
    }
  | { config: string; unverifiable: string }

/** End offset (exclusive) of the JSON string literal opening at `start`. */
function stringEnd(text: string, start: number): number {
  let j = start + 1
  while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1
  return j + 1
}

/**
 * JSONC to JSON text: blank out `//` and block comments (outside strings),
 * then drop trailing commas, keeping every newline so offsets map to the same
 * line numbers.
 */
export function stripJsonc(text: string): string {
  let bare = ''
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') {
      const end = stringEnd(text, i)
      bare += text.slice(i, end)
      i = end - 1
    } else if (text.startsWith('//', i) || text.startsWith('/*', i)) {
      const close = text.startsWith('//', i) ? '\n' : '*/'
      const found = text.indexOf(close, i + 2)
      const stop = found === -1 ? text.length : found + (close === '*/' ? 2 : 0)
      bare += text.slice(i, stop).replace(/[^\n]/g, ' ')
      i = stop - 1
    } else {
      bare += text[i]
    }
  }
  let out = ''
  for (let i = 0; i < bare.length; i++) {
    if (bare[i] === '"') {
      const end = stringEnd(bare, i)
      out += bare.slice(i, end)
      i = end - 1
    } else if (bare[i] === ',' && /^\s*[}\]]/.test(bare.slice(i + 1))) {
      out += ' '
    } else {
      out += bare[i]
    }
  }
  return out
}

/** The 1-based line of each `"key":` in `text` from `from` to `to`, in order. */
function keyLines(
  text: string,
  key: string,
  from: number,
  to: number
): number[] {
  const quoted = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  const re = new RegExp(`${quoted}\\s*:`, 'g')
  re.lastIndex = from
  const lines: number[] = []
  for (let m = re.exec(text); m && m.index < to; m = re.exec(text))
    lines.push(text.slice(0, m.index).split('\n').length)
  return lines
}

/** Offset span of the array value of the top-level `"overrides"` key. */
function overridesSpan(text: string): [number, number] {
  const key = /"overrides"\s*:\s*\[/.exec(text)
  if (!key) return [0, 0]
  let depth = 0
  for (let i = key.index + key[0].length - 1; i < text.length; i++) {
    const c = text[i]
    if (c === '"') i = stringEnd(text, i) - 1
    else if (c === '[' || c === '{') depth++
    else if (c === ']' || c === '}') {
      depth--
      if (depth === 0) return [key.index, i + 1]
    }
  }
  return [key.index, text.length]
}

const first = (value: unknown) => (Array.isArray(value) ? value[0] : value)
/** oxlint severities that disable a rule ("allow" is oxlint's alias of off). */
export const oxlintDisables = (value: unknown) => {
  const v = first(value)
  return v === 0 || (typeof v === 'string' && /^(?:off|allow)$/i.test(v))
}
/** stylelint values that disable a rule. */
export const stylelintDisables = (value: unknown) => {
  const v = first(value)
  return v === null || v === false
}

type Override = { files?: unknown; rules?: Record<string, unknown> }
/** A parsed linter config: any top-level keys (`rules`, `$schema`, ...), of
 *  which only `overrides` carries carve-outs this guard reads. */
type LinterConfig = { overrides?: unknown; [key: string]: unknown }

/**
 * Every rule an override turns off. `text` (the stripped JSON source) adds a
 * line number to each hit; a JS/TS config has none.
 */
export function overrideDisables(
  config: string,
  parsed: LinterConfig,
  disables: (value: unknown) => boolean,
  text?: string
): ConfigFinding[] {
  const overrides = Array.isArray(parsed.overrides)
    ? (parsed.overrides as Override[])
    : []
  const [from, to] = text ? overridesSpan(text) : [0, 0]
  const seen = new Map<string, number>()
  const findings: ConfigFinding[] = []
  for (const override of overrides) {
    for (const [rule, value] of Object.entries(override?.rules ?? {})) {
      const occurrence = seen.get(rule) ?? 0
      seen.set(rule, occurrence + 1)
      if (!disables(value)) continue
      const line = text ? keyLines(text, rule, from, to)[occurrence] : undefined
      findings.push({
        config,
        ...(line ? { line } : {}),
        rule,
        value,
        files: [override.files ?? '(no files)'].flat().join(', '),
      })
    }
  }
  return findings
}

const OXLINT_JSON = /^\.oxlintrc(?:\.[\w-]+)*\.jsonc?$/
const OXLINT_MODULE = /^oxlint\.config\.[cm]?[jt]s$/
const STYLELINT_MODULE = /^(?:stylelint\.config|\.stylelintrc)\.[cm]?[jt]s$/
const STYLELINT_JSON = /^\.stylelintrc(?:\.json)?$/
const STYLELINT_YAML = /^\.stylelintrc\.ya?ml$/

/** Every oxlint / stylelint config at `root` and the carve-outs in each. */
export async function scanLinterConfigs(
  root: string
): Promise<{ configs: string[]; findings: ConfigFinding[] }> {
  const configs: string[] = []
  const findings: ConfigFinding[] = []
  const names = readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => entry.name)
    .sort()
  const unreadable = (name: string, why: string) =>
    findings.push({ config: name, unverifiable: why })
  for (const name of names) {
    const path = join(root, name)
    const isOxlintJson = OXLINT_JSON.test(name)
    const isStylelintJson = STYLELINT_JSON.test(name)
    if (isOxlintJson || isStylelintJson) {
      configs.push(name)
      const text = stripJsonc(readFileSync(path, 'utf8'))
      try {
        const disables = isOxlintJson ? oxlintDisables : stylelintDisables
        findings.push(
          ...overrideDisables(name, JSON.parse(text), disables, text)
        )
      } catch (error) {
        unreadable(name, `cannot parse: ${(error as Error).message}`)
      }
    } else if (OXLINT_MODULE.test(name) || STYLELINT_MODULE.test(name)) {
      configs.push(name)
      const disables = OXLINT_MODULE.test(name)
        ? oxlintDisables
        : stylelintDisables
      const loaded = (await import(pathToFileURL(path).href)) as {
        default?: unknown
      }
      const parsed = (loaded.default ?? loaded) as { overrides?: unknown }
      findings.push(...overrideDisables(name, parsed, disables))
    } else if (STYLELINT_YAML.test(name)) {
      configs.push(name)
      unreadable(
        name,
        'YAML config: this guard cannot read it; use stylelint.config.mjs'
      )
    } else if (name === 'package.json') {
      const pkg = JSON.parse(readFileSync(path, 'utf8')) as {
        stylelint?: { overrides?: unknown }
      }
      if (pkg.stylelint) {
        configs.push(`${name}#stylelint`)
        findings.push(
          ...overrideDisables(
            `${name}#stylelint`,
            pkg.stylelint,
            stylelintDisables
          )
        )
      }
    }
  }
  return { configs, findings }
}

/** One printable line per config finding. */
export function formatConfigFinding(f: ConfigFinding): string {
  if ('unverifiable' in f)
    return `${f.config}: ${f.unverifiable} — a linter config this guard cannot read could hide a carve-out`
  return `${f.config}${f.line ? `:${f.line}` : ''}: override for ${f.files} turns ${f.rule} off (${JSON.stringify(f.value)}) — a file-scoped disable is a suppression: fix the code instead`
}

async function selftest(): Promise<void> {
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
  {
    using folder = scratchDir('lint-no-suppressions-')
    const scratch = folder.path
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
  }

  // Linter-config carve-outs. oxlint (JSONC): every disabling shape in an
  // override is caught AT ITS LINE; top-level choices, enabling or retuning
  // overrides, and text inside comments or strings are not.
  const lineOf = (f: ConfigFinding) => ('rule' in f ? f.line : undefined)
  const ruleOf = (f: ConfigFinding) => ('rule' in f ? f.rule : '(unverifiable)')
  const oxlintPlant = [
    '// "overrides": [{ "rules": { "x": "off" } }] in a comment is not config',
    '{',
    '  "$schema": "https://example.com/schema.json", // a "//" in a string survives',
    '  "rules": { "no-var": "off", "typescript/no-explicit-any": 0 },',
    '  "overrides": [',
    '    {',
    '      "files": ["src/**/*.stories.tsx"],',
    '      "rules": {',
    '        "storybook/no-redundant-story-name": "off", // HIT',
    '        "react/rules-of-hooks": 0, // HIT',
    '        "jsdoc/check-tag-names": ["off", { "x": 1 }], // HIT',
    '        "no-console": [0], // HIT',
    '        "no-alert": "allow", // HIT',
    '        "eqeqeq": "OFF", // HIT',
    '        "no-debugger": "error",',
    '        "no-empty": ["warn", { "allowEmptyCatch": true }],',
    '      },',
    '    },',
    '    /* { "files": ["a.ts"], "rules": { "no-var": "off" } } */',
    '    { "files": "src/utils/**/*.ts", "rules": { "react/rules-of-hooks": "error", "no-var": "off" } }, // HIT',
    '  ],',
    '}',
  ].join('\n')
  const stripped = stripJsonc(oxlintPlant)
  assert.equal(stripped.split('\n').length, oxlintPlant.split('\n').length)
  const oxlintHits = overrideDisables(
    '.oxlintrc.json',
    JSON.parse(stripped),
    oxlintDisables,
    stripped
  )
  assert.deepEqual(
    oxlintHits.map(lineOf),
    oxlintPlant
      .split('\n')
      .flatMap((line, i) => (line.includes('// HIT') ? [i + 1] : [])),
    'every oxlint override disable, at its own line'
  )

  // stylelint (a config module's object): null / false, alone or first in an
  // array, inside an override; a top-level null and enabling values are clean.
  const stylelintHits = overrideDisables(
    'stylelint.config.mjs',
    {
      rules: { 'selector-class-pattern': null },
      overrides: [
        {
          files: ['src/styles/global.css'],
          rules: { 'declaration-property-value-disallowed-list': null },
        },
        {
          files: 'src/a.css',
          rules: {
            'color-no-hex': [null, { severity: 'warning' }],
            'block-no-empty': false,
            'unit-no-unknown': [false],
          },
        },
        {
          files: ['src/**/*.css'],
          rules: {
            'media-feature-range-notation': 'prefix',
            'color-named': [true, {}],
            'length-zero-no-unit': true,
          },
        },
      ],
    },
    stylelintDisables
  )
  assert.deepEqual(stylelintHits.map(ruleOf), [
    'declaration-property-value-disallowed-list',
    'color-no-hex',
    'block-no-empty',
    'unit-no-unknown',
  ])

  // Discovery on disk: each config family is found and read; a config the
  // guard cannot read reds; a non-linter JSON file is not a config.
  let onDisk: Awaited<ReturnType<typeof scanLinterConfigs>>
  {
    using folder = scratchDir('lint-no-suppressions-configs-')
    const dir = folder.path
    const plant = (name: string, text: string) =>
      writeFileSync(join(dir, name), text)
    plant(
      '.oxlintrc.json',
      '{ "rules": { "no-var": "off" }, "overrides": [{ "files": ["a.ts"], "rules": { "no-var": "error" } }] }'
    )
    plant(
      '.oxlintrc.extra.jsonc',
      '// extra\n{ "overrides": [\n  { "files": ["b.ts"], "rules": { "no-var": "off" } },\n] }\n'
    )
    plant('.oxlintrc.broken.json', '{ "overrides": [')
    plant(
      'stylelint.config.mjs',
      "export default { rules: { a: null }, overrides: [{ files: ['x.css'], rules: { 'color-no-hex': null } }] }\n"
    )
    plant('.stylelintrc.yaml', 'rules: {}\n')
    plant(
      'package.json',
      JSON.stringify({
        stylelint: {
          overrides: [{ files: 'y.css', rules: { 'block-no-empty': false } }],
        },
      })
    )
    plant('tsconfig.json', '{ "overrides": [{ "rules": { "x": "off" } }] }')
    onDisk = await scanLinterConfigs(dir)
  }
  assert.deepEqual(onDisk.configs, [
    '.oxlintrc.broken.json',
    '.oxlintrc.extra.jsonc',
    '.oxlintrc.json',
    '.stylelintrc.yaml',
    'package.json#stylelint',
    'stylelint.config.mjs',
  ])
  assert.deepEqual(
    onDisk.findings.map(f => `${f.config}:${ruleOf(f)}:${lineOf(f) ?? '-'}`),
    [
      '.oxlintrc.broken.json:(unverifiable):-',
      '.oxlintrc.extra.jsonc:no-var:3',
      '.stylelintrc.yaml:(unverifiable):-',
      'package.json#stylelint:block-no-empty:-',
      'stylelint.config.mjs:color-no-hex:-',
    ]
  )
  console.log(
    `lint-no-suppressions selftest: ${planted.length} planted directives, ${BULK_SUPPRESSION_FILES.length} planted bulk-suppression files, ${oxlintHits.length} oxlint + ${stylelintHits.length} stylelint override disables, and ${onDisk.findings.length} on-disk config hits across ${onDisk.configs.length} planted configs detected; clean input passes`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    await selftest()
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
    const { configs, findings } = await scanLinterConfigs(ROOT)
    for (const f of findings) {
      console.error(formatConfigFinding(f))
      count++
    }
    if (!configs.length) {
      console.error(
        'no oxlint or stylelint config found at the repo root — the config scan is broken, not clean'
      )
      count++
    }
    console.log(
      `lint-no-suppressions: ${count} suppressions across ${files.length} files (repo root, ${SCAN_ROOTS.join(', ')}) + ${configs.length} linter configs (${configs.join(', ')}) + ${BULK_SUPPRESSION_FILES.length} bulk-suppression file names`
    )
    process.exitCode = count ? 1 : 0
  }
}
