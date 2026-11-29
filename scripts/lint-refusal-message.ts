/**
 * Every refused write is announced in words: error-to-text goes through
 * src/utils/refusalMessage.ts, never a hand-rolled `.message` read.
 *
 * The class (code review round 2 of goobs-frontend#87): seven save paths read
 * `error instanceof Error ? error.message : fallback`. An Error with an empty
 * message passes the instanceof test, so the alert text was '' and the
 * `error && <Alert>` guard rendered nothing: the save was refused and nothing
 * said so. Only one site had the extra emptiness check, and its copy had
 * already drifted from the rest. refusalMessage is the one home.
 *
 * This guard reds on a `.message` read within three lines after an
 * `instanceof Error` test, and on a `.message` read (also through `?.`) of
 * any value typed as an Error within three lines of that typing: a cast
 * (`(x as Error).message`, `const err = e as Error`) or an annotation
 * (`.catch((e: Error) => ...)`). It scans every src file except the helper
 * itself and stories, printing file:line and always the files-scanned
 * denominator.
 *
 * Usage: bun scripts/lint-refusal-message.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const HELPER = 'src/utils/refusalMessage.ts'
const WINDOW = 3

/** A `.message` read, direct or optional (`?.message`). */
const MESSAGE_READ = String.raw`\s*\??\.message\b`
/** Names a line types as an Error: a cast, or an annotation. */
const ERROR_TYPED = [
  /\b(\w+)\s*=\s*[\w.$]+\s+as\s+Error\b/g,
  /\b(\w+)\s*\??\s*:\s*Error\b(?!\w)/g,
]

export function findHandRolledMessages(source: string): number[] {
  const lines = source.split(/\r?\n/)
  const hits = new Set<number>()
  lines.forEach((line, index) => {
    const window = lines.slice(index, index + WINDOW + 1).join('\n')
    if (new RegExp(String.raw`\bas Error\)${MESSAGE_READ}`).test(line))
      hits.add(index + 1)
    if (/\binstanceof Error\b/.test(line) && /\.message\b/.test(window))
      hits.add(index + 1)
    for (const typing of ERROR_TYPED) {
      for (const [, name] of line.matchAll(typing)) {
        if (new RegExp(String.raw`\b${name}${MESSAGE_READ}`).test(window))
          hits.add(index + 1)
      }
    }
  })
  return [...hits].sort((a, b) => a - b)
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listSourceFiles(path)
    return /\.tsx?$/.test(entry.name) && !/\.stories\.tsx?$/.test(entry.name)
      ? [path]
      : []
  })
}

function selftest(): void {
  const planted = [
    "setError(error instanceof Error ? error.message : 'Could not save')",
    "setError(\n  raised instanceof Error && raised.message\n    ? raised.message\n    : 'Try again.'\n)",
    "const text =\n  failure instanceof Error\n    ? failure.message\n    : fallback",
    "setError((error as Error).message)",
    "setError((error as Error)?.message ?? 'Could not save')",
    'const err = e as Error\nsetError(err.message)',
    '.catch((e: Error) => setError(e.message))',
    'function show(failure: Error) {\n  setError(failure?.message)\n}',
  ]
  for (const source of planted)
    assert.equal(findHandRolledMessages(source).length, 1, `missed: ${source}`)
  const clean = [
    "setError(refusalMessage(error, 'Could not save'))",
    'if (raised instanceof Error) throw raised',
    "const message = 'The status message is shown below'",
    'onError?: (error: Error) => void',
    'const err = e as Error\nthrow err',
    "const notice = { message: 'Saved' }\nshow(notice.message)",
  ].join('\n')
  assert.deepEqual(findHandRolledMessages(clean), [])
  console.log(
    `lint-refusal-message selftest: ${planted.length} planted hand-rolled reads detected; clean input passes`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const files = listSourceFiles(join(ROOT, 'src'))
    let count = 0
    for (const file of files) {
      const path = relative(ROOT, file).replaceAll('\\', '/')
      if (path === HELPER) continue
      for (const line of findHandRolledMessages(readFileSync(file, 'utf8'))) {
        console.error(
          `${path}:${line}: hand-rolled error message — use refusalMessage(error, fallback) from ${HELPER}; an Error with an empty message would announce nothing`
        )
        count++
      }
    }
    console.log(
      `lint-refusal-message: ${count} hand-rolled error-message reads across ${files.length} src files`
    )
    if (count > 0) process.exit(1)
  }
}
