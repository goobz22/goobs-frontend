/**
 * The latest-ref pattern has one home: src/utils/useLatestRef.ts, which syncs
 * the ref during the commit (a layout effect).
 *
 * The class (code review round 10 of goobs-frontend#87): six components kept
 * a ref to the latest prop with a hand-rolled `useEffect(() => { ref.current =
 * value })`. A passive effect runs after paint, so until then each ref still
 * held the previous render's value: an Escape pressed in that window called
 * the old onClose (Dialog, Panel, Popover), a capture read old handlers
 * (SignatureField), and a write that settled in it was told the form was
 * still on the record it had left (useWriteBoundary). One of the six (IPAM
 * Address) was never read at all.
 *
 * This guard reds, in every src file except the home, printing file:line and
 * always the files-scanned denominator, on an effect (`useEffect`,
 * `useLayoutEffect`, `useInsertionEffect`) whose whole body is assignments to
 * `.current`: use `useLatestRef(value)` instead. An effect that also does other
 * work (attaching a listener, measuring a node) is not this pattern. It reads
 * the syntax tree, so the layout does not matter: a one-line effect, an
 * assignment whose value spans lines, a function expression or an expression
 * body are all caught (code review round 11: a line-by-line pattern missed
 * the first two).
 *
 * Usage: bun scripts/lint-latest-ref.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dir, '..')
const HOME = 'src/utils/useLatestRef.ts'

const EFFECTS = new Set(['useEffect', 'useLayoutEffect', 'useInsertionEffect'])

/** `x.current = ...` (in any parentheses). */
function assignsCurrent(node: ts.Expression): boolean {
  while (ts.isParenthesizedExpression(node)) node = node.expression
  return (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    ts.isPropertyAccessExpression(node.left) &&
    node.left.name.text === 'current'
  )
}

/**
 * The lines of each effect (`useEffect`, `React.useLayoutEffect`, ...) whose
 * callback does nothing but assign to `.current`, with or without a
 * dependency list.
 */
export function findHandRolledLatestRefs(source: string): number[] {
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
      const callee = node.expression
      const name = ts.isIdentifier(callee)
        ? callee.text
        : ts.isPropertyAccessExpression(callee)
          ? callee.name.text
          : ''
      const callback = node.arguments[0]
      if (
        EFFECTS.has(name) &&
        callback &&
        (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))
      ) {
        const body = callback.body
        const onlyRefWrites = ts.isBlock(body)
          ? body.statements.length > 0 &&
            body.statements.every(
              statement =>
                ts.isExpressionStatement(statement) &&
                assignsCurrent(statement.expression)
            )
          : assignsCurrent(body)
        if (onlyRefWrites)
          lines.push(
            file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
          )
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return lines
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listSourceFiles(path)
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

function selftest(): void {
  const planted = [
    'const onCloseRef = useRef(onClose)\nuseEffect(() => {\n  onCloseRef.current = onClose\n}, [onClose])',
    'useEffect(() => {\n  emitRef.current = { onChange, onBlur }\n  disabledRef.current = disabled\n})',
    'useLayoutEffect(() => {\n  latest.current = value\n}, [value])',
    'useInsertionEffect(() => {\n  handlerRef.current = handler\n})',
    'React.useEffect(() => {\n    valueRef.current = value\n    stateRef.current = state\n  }, [value, state])',
    // Layouts a line-by-line pattern missed (code review round 11).
    'useEffect(() => { ref.current = value }, [value])',
    'useEffect(() => {\n  handlersRef.current = {\n    onChange,\n    onBlur,\n  }\n}, [onChange, onBlur])',
    'useLayoutEffect(function sync() {\n  latest.current = value\n})',
    'useEffect(() => (latest.current = value))',
  ]
  for (const source of planted)
    assert.ok(findHandRolledLatestRefs(source).length >= 1, `missed: ${source}`)
  const clean = [
    'const onCloseRef = useLatestRef(onClose)',
    'useEffect(() => {\n  nodeRef.current = element\n  observer.observe(element)\n}, [element])',
    'useEffect(() => {\n  if (!open) return\n  focusRef.current?.focus()\n}, [open])',
    'useLayoutEffect(() => {\n  commentTask.current = taskId\n  commentRevision.current++\n}, [taskId])',
    'const handle = () => {\n  pendingRef.current = true\n}',
    'useEffect(() => {}, [])',
    'useEffect(() => { ref.current = value; return () => observer.disconnect() })',
    'useEffect(() => { if (ready) ref.current = value }, [ready, value])',
    'useMemo(() => { ref.current = value }, [value])',
  ].join('\n')
  assert.deepEqual(findHandRolledLatestRefs(clean), [])
  console.log(
    `lint-latest-ref selftest: ${planted.length} planted hand-rolled latest refs detected; clean input passes`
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
      if (path === HOME) continue
      for (const line of findHandRolledLatestRefs(readFileSync(file, 'utf8'))) {
        console.error(
          `${path}:${line}: hand-rolled latest ref — use useLatestRef(value) from ${HOME}; a passive effect leaves the ref stale until after paint`
        )
        count++
      }
    }
    console.log(
      `lint-latest-ref: ${count} hand-rolled latest refs across ${files.length} src files`
    )
    if (count > 0) process.exit(1)
  }
}
