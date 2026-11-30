/**
 * A form field's test selector has one home:
 * src/components/Field/Shell/identity.ts, which emits `data-field-name`
 * (`dataFieldName ?? name`).
 *
 * The class (code review round 14 of goobs-frontend#87): about 40 field roots
 * hand-rolled the selector (`data-field-name={dataFieldName ?? name}`, or
 * `{dataFieldName}`, `{fieldName}`, `{rest.name}`, a conditional object
 * key): one formula, many copies, free to diverge. The Form once read
 * ownership from it (round 12, wrong once a field is renamed); it reads
 * nothing from it now (round 15).
 *
 * This guard reds, in every src file except the home and story files,
 * printing file:line and always the files-scanned denominator, on the
 * attribute emitted by hand: a JSX attribute, an object key (plain, quoted or
 * computed), a `setAttribute` / `toggleAttribute` call, a `dataset.fieldName`
 * write, or HTML markup in a string. It reads the syntax
 * tree, so a comment or a CSS selector (`[data-field-name="email"]`) is not
 * an emission. Spread the home's `fieldIdentity(name, dataFieldName)` (or its
 * `innerControlIdentity` / `columnCellIdentity`) instead.
 *
 * Usage: bun scripts/lint-field-identity.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dir, '..')
const HOME = 'src/components/Field/Shell/identity.ts'
const HOME_EXPORTS = new Set([
  'fieldIdentity',
  'innerControlIdentity',
  'columnCellIdentity',
])

const ATTRIBUTES = new Set(['data-field-name'])
const DATASET_KEYS = new Set(['fieldName'])
const ATTRIBUTE_CALLS = new Set(['setAttribute', 'toggleAttribute'])
/** The attribute written as markup (`<div data-field-name="x">`), not read. */
const MARKUP = /(?:^|[\s<'"`])data-field-name\s*=/

/** A literal string's text (quoted or a substitution-free template). */
function literalText(node: ts.Node | undefined): string | undefined {
  return node &&
    (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    ? node.text
    : undefined
}

/** A property name's text: identifier, quoted, or a computed literal. */
function propertyNameText(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text
  if (ts.isComputedPropertyName(name)) return literalText(name.expression)
  return undefined
}

/** `x.dataset` or a bare `dataset`. */
const isDataset = (owner: ts.Expression): boolean =>
  (ts.isPropertyAccessExpression(owner) && owner.name.text === 'dataset') ||
  (ts.isIdentifier(owner) && owner.text === 'dataset')

/** `x.dataset.fieldName` or `x.dataset['fieldName']`. */
function isDatasetWrite(target: ts.Expression): boolean {
  if (ts.isPropertyAccessExpression(target))
    return DATASET_KEYS.has(target.name.text) && isDataset(target.expression)
  if (ts.isElementAccessExpression(target)) {
    const key = literalText(target.argumentExpression)
    return (
      key !== undefined && DATASET_KEYS.has(key) && isDataset(target.expression)
    )
  }
  return false
}

export interface FieldIdentityScan {
  /** Lines (1-based) that emit an identity attribute by hand. */
  handRolled: number[]
  /** Calls to the home's identity functions (the emissions that are fine). */
  throughHome: number
}

/** Scan one source file's syntax tree. */
export function scanFieldIdentity(source: string): FieldIdentityScan {
  const file = ts.createSourceFile(
    'source.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  const handRolled = new Set<number>()
  let throughHome = 0
  const flag = (node: ts.Node): void => {
    handRolled.add(
      file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
    )
  }
  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node) && ATTRIBUTES.has(node.name.getText(file)))
      flag(node)
    else if (ts.isPropertyAssignment(node)) {
      const name = propertyNameText(node.name)
      if (name !== undefined && ATTRIBUTES.has(name)) flag(node)
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression
      const method = ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : ts.isIdentifier(callee)
          ? callee.text
          : ''
      if (ATTRIBUTE_CALLS.has(method)) {
        const attribute = literalText(node.arguments[0])
        if (attribute !== undefined && ATTRIBUTES.has(attribute)) flag(node)
      }
      if (method === 'setAttributeNS') {
        const attribute = literalText(node.arguments[1])
        if (attribute !== undefined && ATTRIBUTES.has(attribute)) flag(node)
      }
      if (ts.isIdentifier(callee) && HOME_EXPORTS.has(callee.text))
        throughHome++
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      isDatasetWrite(node.left)
    )
      flag(node)
    else if (
      (ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)) &&
      MARKUP.test(node.text)
    )
      flag(node)
    ts.forEachChild(node, visit)
  }
  visit(file)
  return { handRolled: [...handRolled].sort((a, b) => a - b), throughHome }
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
    // The shapes the roots hand-rolled before the home existed.
    '<div data-field-name={dataFieldName ?? name} />',
    '<input name={name} data-field-name={dataFieldName} />',
    '<label data-field-name={fieldName}>x</label>',
    '<input data-field-name={rest.name} {...rest} />',
    '<input\n  data-field-name={\n    (props as Props).name\n  }\n/>',
    '<td data-field-name={column.field} role="gridcell" />',
    '<div data-field-name="email" />',
    "const p = { ...(resolved && { 'data-field-name': resolved }) }",
    '<div data-field-name={renamed ? dataFieldName : name} />',
    'const p = { "data-field-name": name }',
    // Other ways to put the attribute on an element.
    "const p = { ['data-field-name']: name }",
    'const p = { [`data-field-name`]: name }',
    "element.setAttribute('data-field-name', name)",
    "element.toggleAttribute('data-field-name', true)",
    "element.setAttributeNS(null, 'data-field-name', name)",
    'element.dataset.fieldName = name',
    "element.dataset['fieldName'] = name",
    'host.innerHTML = `<div data-field-name="${name}"></div>`',
    'host.innerHTML = \'<input data-field-name="email">\'',
  ]
  for (const source of planted)
    assert.ok(
      scanFieldIdentity(source).handRolled.length >= 1,
      `missed: ${source}`
    )
  const clean = [
    '<div {...fieldIdentity(name, dataFieldName)} />',
    '<input {...innerControlIdentity(dataFieldName)} />',
    '<td {...columnCellIdentity(column.field)} />',
    '<FieldShell dataFieldName={dataFieldName} name={name} />',
    "const root = element.closest('[data-field-name]')",
    'const sel = `[data-field-name="${field}"] input`',
    'page.locator(\'[data-field-name="email"]\')',
    'const value = element.dataset.fieldName',
    "const value = element.getAttribute('data-field-name')",
    "element.removeAttribute('data-field-name')",
    "const { 'data-field-name': selector } = props",
    "interface P { 'data-field-name'?: string }",
    '// emitted as data-field-name="<value>" on the wrapper',
    '/** `[data-field-name="email"] input` locators */',
    'const text = "a data-field-name attribute"',
  ].join('\n')
  const scan = scanFieldIdentity(clean)
  assert.deepEqual(scan.handRolled, [], 'clean input flagged')
  assert.equal(scan.throughHome, 3, 'home calls not counted')
  console.log(
    `lint-field-identity selftest: ${planted.length} planted hand-rolled identity emissions detected; clean input passes`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const files = listSourceFiles(join(ROOT, 'src'))
    let count = 0
    let scanned = 0
    let throughHome = 0
    for (const file of files) {
      const path = relative(ROOT, file).replaceAll('\\', '/')
      if (path === HOME) continue
      scanned++
      const scan = scanFieldIdentity(readFileSync(file, 'utf8'))
      throughHome += scan.throughHome
      for (const line of scan.handRolled) {
        console.error(
          `${path}:${line}: hand-rolled field identity attribute — spread fieldIdentity(name, dataFieldName) (or innerControlIdentity / columnCellIdentity) from ${HOME}, so the selector formula has one home`
        )
        count++
      }
    }
    console.log(
      `lint-field-identity: ${count} hand-rolled field identity emissions across ${scanned} src files (${throughHome} through ${HOME})`
    )
    if (count > 0) process.exit(1)
  }
}
