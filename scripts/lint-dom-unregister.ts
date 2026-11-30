/**
 * A happy-dom test file unregisters the DOM through one home:
 * scripts/__tests__/dom.ts (`unregisterDom`), which lets React's scheduler run
 * every render already queued before the globals go.
 *
 * The class (code review round 32 of goobs-frontend#87): fourteen test files
 * each called `GlobalRegistrator.unregister()` in their afterAll. A render
 * React queued outside act (AnimationWrapper's animation timer firing inside a
 * slow test) ran after the globals were deleted, threw "window is not defined"
 * between test files, and failed the whole suite on a loaded host only.
 *
 * This guard reds, in every scripts file except the home, printing file:line
 * and always the files-scanned denominator, on a call of
 * `GlobalRegistrator.unregister` (in any spacing, through any optional
 * chaining): use `unregisterDom()` from the home instead. It reads the syntax
 * tree, so comments and strings that name the call are not calls.
 *
 * Usage: bun scripts/lint-dom-unregister.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dir, '..')
const HOME = 'scripts/__tests__/dom.ts'

/** The lines that call `GlobalRegistrator.unregister`. */
export function findDirectUnregisters(source: string): number[] {
  const file = ts.createSourceFile(
    'source.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  const lines: number[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      let callee: ts.Expression = node.expression
      while (ts.isParenthesizedExpression(callee)) callee = callee.expression
      if (
        ts.isPropertyAccessExpression(callee) &&
        callee.name.text === 'unregister' &&
        ts.isIdentifier(callee.expression) &&
        callee.expression.text === 'GlobalRegistrator'
      )
        lines.push(
          file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
        )
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return lines
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory())
      return entry.name === 'node_modules' ? [] : listSourceFiles(path)
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

function selftest(): void {
  const planted = [
    'afterAll(async () => GlobalRegistrator.unregister())',
    'afterAll(() => {\n  GlobalRegistrator.unregister()\n})',
    'await GlobalRegistrator.unregister()',
    'GlobalRegistrator\n  .unregister()',
    'afterAll(async () => GlobalRegistrator?.unregister())',
    '(GlobalRegistrator.unregister)()',
  ]
  for (const source of planted)
    assert.ok(findDirectUnregisters(source).length >= 1, `missed: ${source}`)
  const clean = [
    "import { unregisterDom } from './dom'",
    'afterAll(unregisterDom)',
    'GlobalRegistrator.register()',
    '// GlobalRegistrator.unregister() in a comment is no call',
    "const note = 'GlobalRegistrator.unregister()'",
    'other.unregister()',
  ].join('\n')
  assert.deepEqual(findDirectUnregisters(clean), [])
  console.log(
    `lint-dom-unregister selftest: ${planted.length} planted direct unregisters detected; clean input passes`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const files = listSourceFiles(join(ROOT, 'scripts'))
    let count = 0
    for (const file of files) {
      const path = relative(ROOT, file).replaceAll('\\', '/')
      if (path === HOME || path === 'scripts/lint-dom-unregister.ts') continue
      for (const line of findDirectUnregisters(readFileSync(file, 'utf8'))) {
        console.error(
          `${path}:${line}: direct GlobalRegistrator.unregister: use unregisterDom() from ${HOME}, which lets React's scheduler run what is queued before the DOM goes`
        )
        count++
      }
    }
    console.log(
      `lint-dom-unregister: ${count} direct unregisters across ${files.length} scripts files`
    )
    if (count > 0) process.exit(1)
  }
}
