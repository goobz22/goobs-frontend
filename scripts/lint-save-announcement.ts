/**
 * W-1996 / ThothOS #1184: a completed attempt is not necessarily a successful save.
 * Universe: the single shared SaveButton pending-transition expression. Evaluate
 * its actual AST against pending, success, error and unknown states using distinct
 * caller labels. Unknown must use unknownLabel, never completedLabel/failedLabel.
 * This guards the shared mechanism, including consumers that omit outcome.
 * Unsupported expressions and a missing/duplicated transition refuse a verdict.
 */
import * as ts from 'typescript'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

type Value = string | boolean | undefined

function evaluate(node: ts.Expression, values: Record<string, Value>): Value {
  if (ts.isParenthesizedExpression(node))
    return evaluate(node.expression, values)
  if (ts.isIdentifier(node) && Object.hasOwn(values, node.text))
    return values[node.text]
  if (ts.isStringLiteral(node)) return node.text
  if (ts.isConditionalExpression(node))
    return evaluate(
      evaluate(node.condition, values) ? node.whenTrue : node.whenFalse,
      values
    )
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
  )
    return evaluate(node.left, values) === evaluate(node.right, values)
  throw new Error(`Unsupported announcement expression: ${node.getText()}`)
}

export function inspectSaveAnnouncement(source: string): string[] {
  const sf = ts.createSourceFile(
    'SaveButton.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  const transitions: ts.CallExpression[] = []
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'setAnnouncement'
    )
      transitions.push(node)
    ts.forEachChild(node, visit)
  }
  visit(sf)
  if (transitions.length !== 1 || transitions[0]?.arguments.length !== 1)
    return [
      `Expected one shared announcement transition; found ${transitions.length}`,
    ]
  const expression = transitions[0].arguments[0]!
  const findings: string[] = []
  for (const pending of [true, false]) {
    for (const outcome of [undefined, 'success', 'error'] as const) {
      const values = {
        pending,
        outcome,
        pendingLabel: 'BUSY',
        completedLabel: 'SUCCESS',
        failedLabel: 'ERROR',
        unknownLabel: 'UNKNOWN',
      }
      const expected = pending
        ? 'BUSY'
        : outcome === 'success'
          ? 'SUCCESS'
          : outcome === 'error'
            ? 'ERROR'
            : 'UNKNOWN'
      try {
        const actual = evaluate(expression, values)
        if (actual !== expected)
          findings.push(
            `pending=${pending}, outcome=${outcome ?? 'unknown'}: ${actual} instead of ${expected}`
          )
      } catch (error) {
        findings.push(String(error))
      }
    }
  }
  return findings
}

export function selftest(): void {
  const cases = [
    [
      'old unknown-as-success',
      "setAnnouncement(pending ? pendingLabel : outcome === 'error' ? failedLabel : completedLabel)",
      false,
    ],
    [
      'correct three outcomes',
      "setAnnouncement(pending ? pendingLabel : outcome === 'success' ? completedLabel : outcome === 'error' ? failedLabel : unknownLabel)",
      true,
    ],
    [
      'error-as-success',
      'setAnnouncement(pending ? pendingLabel : completedLabel)',
      false,
    ],
    ['missing transition', 'const x = 1', false],
    ['uninterpreted helper', 'setAnnouncement(guessOutcome())', false],
  ] as const
  for (const [name, source, clean] of cases)
    if ((inspectSaveAnnouncement(source).length === 0) !== clean)
      throw new Error(`Selftest failed: ${name}`)
  console.log(
    'lint:save-announcement selftest: 4 planted defects rejected; 1 clean control; 6 state combinations each'
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) selftest()
  else {
    const file = resolve(
      import.meta.dir,
      '../src/components/Button/SaveButton.tsx'
    )
    const findings = inspectSaveAnnouncement(readFileSync(file, 'utf8'))
    for (const finding of findings) console.error(`${file}: ${finding}`)
    console.log(
      `lint:save-announcement: ${findings.length} findings over 1 shared SaveButton transition / 6 state combinations`
    )
    process.exitCode = findings.length ? 1 : 0
  }
}
