/**
 * Every temporary folder a script or test makes is removed when it is done:
 * temp folders come only from scripts/scratch.ts, declared so they dispose.
 *
 * The class (code review round 8 of goobs-frontend#87): three browser scripts
 * hand-rolled their own temp folder, bundle and server instead of using
 * scripts/browser-fixture.ts, and two of the three never removed the folder,
 * so every `test:browser` run left a bundle and full-page screenshots in the
 * OS temp directory. The copy that did clean up had its own guard; the shared
 * fixture had another. scratch.ts is the one home, and a folder declared with
 * `using` (or handed to a DisposableStack with `.use()`) cannot be forgotten.
 *
 * This guard reds, in every script and src file, printing file:line and
 * always the files-scanned denominator, on:
 * - a raw temp-folder call (the node:fs mkdtemp family, sync or not) outside
 *   scripts/scratch.ts;
 * - a scratch folder that is not declared with `using` or handed to `.use()`,
 *   so nothing removes it when its scope ends.
 *
 * Usage: bun scripts/lint-scratch-dirs.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const HOME = 'scripts/scratch.ts'
// Spelled in pieces so this file never matches its own patterns.
const RAW_NAME = 'mkd' + 'temp'
const HOME_NAME = 'scratch' + 'Dir'

/** A raw temp-folder call, sync or not, bare or through a namespace. */
const RAW_CALL = new RegExp(String.raw`\b${RAW_NAME}(?:Sync)?\s*\(`, 'g')
/** A call of the home's helper. */
const HOME_CALL = new RegExp(String.raw`\b${HOME_NAME}\s*\(`, 'g')
/** What must come right before a helper call for the folder to dispose. */
const DISPOSED = /(?:\busing\s+\w+\s*=\s*(?:await\s+)?|\.use\(\s*)$/
/** The helper's own definition. */
const DEFINITION = /\bfunction\s+$/

export type Finding = { line: number; kind: 'raw' | 'undisposed' }

export function findUnmanagedScratch(
  source: string,
  { home = false }: { home?: boolean } = {}
): Finding[] {
  const lineOf = (index: number) => source.slice(0, index).split('\n').length
  const findings: Finding[] = []
  if (!home)
    for (const match of source.matchAll(RAW_CALL))
      findings.push({ line: lineOf(match.index), kind: 'raw' })
  for (const match of source.matchAll(HOME_CALL)) {
    const before = source.slice(Math.max(0, match.index - 120), match.index)
    if (DISPOSED.test(before) || DEFINITION.test(before)) continue
    findings.push({ line: lineOf(match.index), kind: 'undisposed' })
  }
  return findings.sort((a, b) => a.line - b.line)
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory())
      return entry.name === 'node_modules' ? [] : listFiles(path)
    return /\.(?:[cm]?[jt]sx?)$/.test(entry.name) ? [path] : []
  })
}

function selftest(): void {
  const planted = [
    `const scratch = await ${RAW_NAME}(join(tmpdir(), 'goobs-'))`,
    `const dir = ${RAW_NAME}Sync(join(tmpdir(), 'case-'))`,
    `const dir = fs.${RAW_NAME}Sync(prefix)`,
    `const dir = await fsp.${RAW_NAME} (prefix)`,
    `const scratch = ${HOME_NAME}('goobs-')`,
    `let scratch\nscratch = ${HOME_NAME}('goobs-')`,
    `export const shared = ${HOME_NAME}('goobs-', base)`,
    `const { path } = ${HOME_NAME}('goobs-')`,
  ]
  for (const source of planted)
    assert.ok(findUnmanagedScratch(source).length >= 1, `missed: ${source}`)
  // The home may make the folder itself, but its callers still dispose.
  assert.deepEqual(
    findUnmanagedScratch(`const path = ${RAW_NAME}Sync(join(parent, prefix))`, {
      home: true,
    }),
    []
  )
  const clean = [
    `using scratch = ${HOME_NAME}('goobs-')`,
    `await using scratch = ${HOME_NAME}('goobs-')`,
    `using scratch = await ${HOME_NAME}('goobs-')`,
    `const scratch = setup.use(${HOME_NAME}('goobs-browser-fixture-'))`,
    `    using fixture = ${HOME_NAME}('case-', base)`,
    `export function ${HOME_NAME}(prefix: string) {}`,
    `import { ${HOME_NAME} } from './scratch'`,
    `// ${RAW_NAME} is refused anywhere but the home`,
  ].join('\n')
  assert.deepEqual(findUnmanagedScratch(clean), [])
  console.log(
    `lint-scratch-dirs selftest: ${planted.length} planted unmanaged temp folders detected; clean input passes`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const files = ['scripts', 'src'].flatMap(dir => listFiles(join(ROOT, dir)))
    let count = 0
    for (const file of files) {
      const path = relative(ROOT, file).replaceAll('\\', '/')
      const source = readFileSync(file, 'utf8')
      for (const finding of findUnmanagedScratch(source, {
        home: path === HOME,
      })) {
        console.error(
          finding.kind === 'raw'
            ? `${path}:${finding.line}: raw temp folder — use ${HOME_NAME}() from ${HOME}, declared with \`using\`, so it is removed when done`
            : `${path}:${finding.line}: scratch folder never disposed — declare it with \`using\` (or hand it to a DisposableStack with \`.use()\`)`
        )
        count++
      }
    }
    console.log(
      `lint-scratch-dirs: ${count} unmanaged temp folders across ${files.length} script and src files`
    )
    if (count > 0) process.exit(1)
  }
}
