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
  const ast = ts.createSourceFile('source.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const hits: number[] = []
  const compares = (node: ts.Node, field: string): boolean => {
    let found = false
    const visit = (part: ts.Node): void => {
      if (ts.isBinaryExpression(part) &&
        [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(part.operatorToken.kind) &&
        [part.left, part.right].some(side => ts.isPropertyAccessExpression(side) && side.name.text === field)) found = true
      ts.forEachChild(part, visit)
    }
    visit(node)
    return found
  }
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
      ['find', 'filter'].includes(node.expression.name.text) && node.arguments[0] &&
      compares(node.arguments[0], 'subStatus')) {
      const receiver = node.expression.expression
      const scopedReceiver = ts.isCallExpression(receiver) &&
        ts.isPropertyAccessExpression(receiver.expression) && receiver.expression.name.text === 'filter' &&
        !!receiver.arguments[0] && compares(receiver.arguments[0], 'statusId')
      if (!compares(node.arguments[0], 'statusId') && !scopedReceiver) {
        hits.push(ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1)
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
  if (bad.some(source => inspectTaskChildIdentity(source).length !== 1) ||
    good.some(source => inspectTaskChildIdentity(source).length !== 0)) throw new Error('task child identity selftest failed')
  console.log(`lint:task-status-identity selftest: ${bad.length} planted + ${good.length} clean controls passed`)
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) selftest()
  else {
    const root = resolve(import.meta.dir, '..')
    let files = 0, findings = 0
    const walk = (directory: string): void => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = resolve(directory, entry.name)
        if (entry.isDirectory()) walk(path)
        else if (/\.[jt]sx?$/.test(entry.name)) {
          files++
          for (const line of inspectTaskChildIdentity(readFileSync(path, 'utf8'))) {
            findings++
            console.error(`${relative(root, path).replaceAll('\\', '/')}:${line} child label lookup needs its parent status`)
          }
        }
      }
    }
    walk(resolve(root, 'src'))
    console.log(`lint:task-status-identity: ${files} file(s), ${findings} unscoped child selection(s)`)
    process.exitCode = findings ? 1 : 0
  }
}
