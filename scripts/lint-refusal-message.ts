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
 * This guard reds, in every src file except the helper itself and stories,
 * printing file:line and always the files-scanned denominator, on:
 * - a `.message` read within three lines after an `instanceof Error` test;
 * - a `.message` read (also through `?.`) of a value typed as an Error
 *   within three lines of that typing: a cast (`(x as Error).message`,
 *   `const err = e as Error`) or an annotation (`(e: Error) => ...`);
 * - a value bound by `catch (e)` or `.catch(e => ...)`, whatever its type,
 *   read as `.message` or turned into text by hand (`String(e)`, `${e}`)
 *   within three lines of the binding;
 * - a `.message` read on a value named like an error (`error`, `err`, `e`,
 *   `raised`, `failure`, `exception`, `loadError`, `saveError`), whose typing
 *   may live elsewhere (a prop typed `Error`, as DataGrid's was).
 *
 * The name heuristic is deliberate: a value named like an error is presumed
 * raised, and its words reach the user through refusalMessage. Comment lines
 * (trimmed text starting with `//`, `/*` or `*`) are prose and never count.
 *
 * Usage: bun scripts/lint-refusal-message.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { escapeRegExp } from './lib/escape-regexp'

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
/**
 * Names a line binds to a raised value whatever its type: a `catch (e)`
 * clause or a `.catch(e => ...)` / `.catch((e) => ...)` callback.
 */
const RAISED_BINDING = [
  /\bcatch\s*\(\s*(\w+)/g,
  /\.catch\(\s*(?:async\s*)?\(?\s*(\w+)\s*(?::[^)=]*)?\)?\s*=>/g,
]
/**
 * A `.message` read on a value NAMED like an error, wherever it was typed
 * (a prop typed `Error` in another file, a hook's error state).
 */
const ERROR_NAMED_MESSAGE = new RegExp(
  String.raw`\b(?:error|err|e|raised|failure|exception|loadError|saveError)${MESSAGE_READ}`
)
/** `.message` on a raised value, or turning it into text by hand. */
const raisedToText = (name: string) => {
  const literal = escapeRegExp(name)
  return new RegExp(
    String.raw`\b${literal}${MESSAGE_READ}|\bString\(\s*${literal}\s*\)|\$\{\s*${literal}\s*\}`
  )
}

/** A comment line: its trimmed text starts with `//`, `/*` or `*`. */
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/

export function findHandRolledMessages(source: string): number[] {
  // Comment lines are blanked, not dropped, so every hit keeps its line.
  const lines = source
    .split(/\r?\n/)
    .map(line => (COMMENT_LINE.test(line) ? '' : line))
  const hits = new Set<number>()
  lines.forEach((line, index) => {
    const window = lines.slice(index, index + WINDOW + 1).join('\n')
    if (new RegExp(String.raw`\bas Error\)${MESSAGE_READ}`).test(line))
      hits.add(index + 1)
    if (/\binstanceof Error\b/.test(line) && /\.message\b/.test(window))
      hits.add(index + 1)
    if (ERROR_NAMED_MESSAGE.test(line)) hits.add(index + 1)
    for (const typing of ERROR_TYPED) {
      for (const [, name] of line.matchAll(typing)) {
        if (
          name &&
          new RegExp(String.raw`\b${escapeRegExp(name)}${MESSAGE_READ}`).test(window)
        )
          hits.add(index + 1)
      }
    }
    for (const binding of RAISED_BINDING) {
      for (const [, name] of line.matchAll(binding)) {
        if (name && raisedToText(name).test(window)) hits.add(index + 1)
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
    '} catch (e: any) {\n  setError(e.message)\n}',
    '} catch (e) {\n  setError(String(e))\n}',
    'save().catch(err => setError(`Save failed: ${err}`))',
    'save().catch(async (problem: unknown) => {\n  setError(String(problem))\n})',
    '<div className={css.errorMessage}>Error: {error.message}</div>',
  ]
  for (const source of planted)
    assert.ok(findHandRolledMessages(source).length >= 1, `missed: ${source}`)
  const clean = [
    "setError(refusalMessage(error, 'Could not save'))",
    'if (raised instanceof Error) throw raised',
    "const message = 'The status message is shown below'",
    'onError?: (error: Error) => void',
    'const err = e as Error\nthrow err',
    "const notice = { message: 'Saved' }\nshow(notice.message)",
    "} catch (e) {\n  setError(refusalMessage(e, 'Could not save'))\n}",
    '} catch (raised) {\n  throw raised\n}',
    "save().catch(err => report(refusalMessage(err, 'Try again.')))",
    'message: alert.message,',
    'errors[path] = issue.message',
    // Comment lines are prose, not reads.
    '/**\n * Never render `error.message` raw: an empty one says nothing.\n * The same goes for err.message and e?.message.\n */',
    "  // error.message can be '' — hence refusalMessage",
    '/* raised.message is never read here */',
  ].join('\n')
  assert.deepEqual(findHandRolledMessages(clean), [])
  // A comment line keeps its line number, and the code after it still counts.
  assert.deepEqual(
    findHandRolledMessages(
      '// error.message in a comment\n * err.message in a JSDoc\nsetError(error.message)'
    ),
    [3]
  )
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
