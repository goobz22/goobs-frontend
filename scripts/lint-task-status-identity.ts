/** W-1970 / #1218. SPEC: docs/task-edit-identity.md.
 * A child label is unique only within its parent. Enumerate actual find/filter
 * predicates over subStatus labels; require a parent comparison in that predicate
 * or its immediately filtered receiver. This syntactic fence does not resolve
 * aliases or arbitrary cross-statement data flow. Runtime mounted controls own
 * stored-ID selection, cancellation and async refusal/retry behavior.
 */
import ts from 'typescript'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, relative } from 'node:path'

export function inspectTaskChildIdentity(source: string): number[] {
  const ast = ts.createSourceFile(
    'source.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  const hits: number[] = []
  const compares = (node: ts.Node, field: string): boolean => {
    let found = false
    const visit = (part: ts.Node): void => {
      if (
        ts.isBinaryExpression(part) &&
        [
          ts.SyntaxKind.EqualsEqualsEqualsToken,
          ts.SyntaxKind.EqualsEqualsToken,
        ].includes(part.operatorToken.kind) &&
        [part.left, part.right].some(
          side =>
            ts.isPropertyAccessExpression(side) && side.name.text === field
        )
      )
        found = true
      ts.forEachChild(part, visit)
    }
    visit(node)
    return found
  }
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ['find', 'filter'].includes(node.expression.name.text) &&
      node.arguments[0] &&
      compares(node.arguments[0], 'subStatus')
    ) {
      const receiver = node.expression.expression
      const scopedReceiver =
        ts.isCallExpression(receiver) &&
        ts.isPropertyAccessExpression(receiver.expression) &&
        receiver.expression.name.text === 'filter' &&
        !!receiver.arguments[0] &&
        compares(receiver.arguments[0], 'statusId')
      if (!compares(node.arguments[0], 'statusId') && !scopedReceiver) {
        hits.push(
          ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1
        )
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
  return hits
}

export function selftest(): void {
  const bad = [
    'children.find(s => s.subStatus === label)',
    'children.filter(s => s.subStatus === label)[0]',
    'children.find(s => label === s.subStatus)',
  ]
  const good = [
    'children.find(s => s.statusId === parent && s.subStatus === label)',
    'children.filter(s => s.statusId === parent).find(s => s.subStatus === label)',
    'children.find(s => s._id === selectedId)',
    '// children.find(s => s.subStatus === label)\nconst example = "children.find(s => s.subStatus === label)"',
  ]
  if (
    bad.some(source => inspectTaskChildIdentity(source).length !== 1) ||
    good.some(source => inspectTaskChildIdentity(source).length !== 0)
  )
    throw new Error('task child identity selftest failed')
  console.log(
    `lint:task-status-identity selftest: ${bad.length} planted + ${good.length} clean controls passed`
  )
}

/** The task bridge must return/await the edit promise at each immediate callsite.
 * A returned callback can still be ignored upstream; real mounted pending/refusal
 * tests establish that the shared completion boundary observes it.
 */
export function inspectTaskEditCompletion(source: string): {
  calls: number
  discarded: number[]
} {
  const ast = ts.createSourceFile(
    'source.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  let calls = 0
  const discarded: number[] = []
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'onEdit' &&
      node.arguments.length === 1
    ) {
      calls++
      // Follow the promise up through the expressions that pass a value on
      // unchanged (a conditional's branch, parentheses, a type assertion):
      // `ok ? onEdit(payload) : refuse()` as an arrow body returns it.
      let carrier: ts.Node = node
      while (
        (ts.isConditionalExpression(carrier.parent) &&
          carrier.parent.condition !== carrier) ||
        ts.isParenthesizedExpression(carrier.parent) ||
        ts.isAsExpression(carrier.parent) ||
        ts.isSatisfiesExpression(carrier.parent) ||
        ts.isNonNullExpression(carrier.parent)
      )
        carrier = carrier.parent
      const parent = carrier.parent
      if (!(
        ts.isAwaitExpression(parent) ||
        ts.isReturnStatement(parent) ||
        (ts.isArrowFunction(parent) && parent.body === carrier)
      )) {
        discarded.push(
          ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1
        )
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
  return { calls, discarded }
}

function completionSelftest(): void {
  const bad = [
    'onEdit(payload); close()',
    'void onEdit(payload)',
    'const save = () => { onEdit(payload) }',
    // A conditional or parentheses around a discarded call still discard it.
    'ok ? onEdit(payload) : refuse(); close()',
    'const save = () => { (onEdit(payload) as Promise<void>) }',
  ]
  // The private board card's TWO-string callback only changes local columns;
  // it has a different void contract, not the one-payload host persistence door.
  const good = [
    'await onEdit(payload)',
    'return onEdit(payload)',
    'taskWrite.run(() => onEdit(payload), close)',
    'onEdit(title, description)',
    // The value a conditional, parentheses or an assertion passes on is the
    // edit promise itself (ProjectBoard's write-access check).
    'const save = (data) => ok ? onEdit(data) : refuse()',
    'const save = (data) => (ok ? refuse() : (onEdit(data) as Promise<void>))',
    'return ok ? onEdit(payload)! : refuse()',
  ]
  if (
    bad.some(s => inspectTaskEditCompletion(s).discarded.length !== 1) ||
    good.some(s => inspectTaskEditCompletion(s).discarded.length !== 0)
  )
    throw new Error('task edit completion selftest failed')
  console.log(
    `lint:task-status-identity completion selftest: ${bad.length} planted + ${good.length} clean controls passed`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
    completionSelftest()
  } else {
    const root = resolve(import.meta.dir, '..')
    let files = 0,
      findings = 0,
      editCalls = 0,
      discardedEdits = 0
    const walk = (directory: string): void => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = resolve(directory, entry.name)
        if (entry.isDirectory()) walk(path)
        else if (/\.[jt]sx?$/.test(entry.name)) {
          files++
          const source = readFileSync(path, 'utf8')
          const label = relative(root, path).replaceAll('\\', '/')
          for (const line of inspectTaskChildIdentity(source)) {
            findings++
            console.error(
              `${label}:${line} child label lookup needs its parent status`
            )
          }
          if (
            label.startsWith('src/components/ProjectBoard/') &&
            !label.endsWith('.stories.tsx')
          ) {
            const completion = inspectTaskEditCompletion(source)
            editCalls += completion.calls
            discardedEdits += completion.discarded.length
            for (const line of completion.discarded)
              console.error(
                `${label}:${line} return or await the task edit promise`
              )
          }
        }
      }
    }
    walk(resolve(root, 'src'))
    console.log(
      `lint:task-status-identity: ${files} file(s), ${findings} unscoped child selection(s), ${editCalls} task edit call(s), ${discardedEdits} discarded promise(s)`
    )
    process.exitCode = findings || discardedEdits ? 1 : 0
  }
}
