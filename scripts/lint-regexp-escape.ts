/**
 * A value interpolated into a RegExp pattern is escaped through one home:
 * scripts/lib/escape-regexp.ts (`escapeRegExp`).
 *
 * The class (CodeQL code scanning, goobs-frontend alerts #186, #200, #202):
 * scripts built patterns such as `new RegExp(`\\b${comp.name}\\b`)` with the
 * value raw (test-impact-map's component folder name), or escaped by hand for
 * only the characters the author thought of (`$` alone in
 * form-error-not-associated; `(`, `'`, `)` and `.` in
 * lint-meeting-affordance-gate). A name holding another metacharacter then
 * matched other text, matched nothing, or threw. Four more files kept their
 * own copy of the escape: forks of one decision.
 *
 * This guard reds, printing file:line and always the denominator (RegExp
 * constructions and files scanned), on a `new RegExp(...)` or `RegExp(...)`
 * call in scripts/ or src/ whose pattern (the first argument) is not provably
 * built from literals and escaped values. A pattern piece is accepted when it
 * is one of these shapes:
 *   - a string, number or template literal with no substitution;
 *   - `escapeRegExp(value)`, imported from an `escape-regexp` module (a local
 *     function of that name is a fork and is not accepted);
 *   - `list.map(escapeRegExp).join(<accepted>)`, an alternation of escaped values;
 *   - `<regex>.source`, where <regex> is a regex literal or a const bound to one
 *     or to `new RegExp(...)`: a pattern SOURCE, deliberately not escaped;
 *   - a `const` in scope whose initializer is itself built only from these
 *     shapes, i.e. a constant pattern string such as
 *     `const MESSAGE_READ = String.raw\`\s*\??\.message\b\``;
 *   - a template, a `String.raw` template, a `+` concatenation or an
 *     `a ? b : c` whose parts are all accepted.
 * A regex value passed whole (`new RegExp(re, 'g')`) is accepted too. Anything
 * else (a parameter, a `let`, a loop variable, a property read, a call, a local
 * escape) is a raw interpolation: wrap a value meant literally in
 * escapeRegExp(), or pass a pattern as a regex's `.source` or a const pattern
 * string. escapeRegExp leaves `-` alone, so never interpolate into a `[...]`
 * character class.
 *
 * It reads the syntax tree and resolves each name through its scopes, so a
 * `new RegExp(` in a comment or a string is no call, and a parameter that
 * shadows a const is a parameter.
 *
 * Usage: bun scripts/lint-regexp-escape.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dir, '..')
const SCANNED_DIRS = ['scripts', 'src']
const SKIPPED_DIRS = new Set(['node_modules', 'dist', 'storybook-static'])
const SOURCE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/
const HELPER = 'escapeRegExp'
const HELPER_MODULE = /(?:^|\/)escape-regexp(?:\.[cm]?[jt]s)?$/

/** What one file holds: how many RegExp constructions, and the lines of the raw ones. */
export interface PatternAudit {
  constructions: number
  raw: number[]
}

type Statements = ts.NodeArray<ts.Statement>

function scriptKind(fileName: string): ts.ScriptKind {
  if (fileName.endsWith('.tsx')) return ts.ScriptKind.TSX
  if (fileName.endsWith('.jsx')) return ts.ScriptKind.JSX
  if (/\.[cm]?js$/.test(fileName)) return ts.ScriptKind.JS
  return ts.ScriptKind.TS
}

function unwrap(node: ts.Expression): ts.Expression {
  let expression = node
  while (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isTypeAssertionExpression(expression)
  )
    expression = expression.expression
  return expression
}

function bindsName(name: ts.BindingName, text: string): boolean {
  if (ts.isIdentifier(name)) return name.text === text
  return name.elements.some(
    element => !ts.isOmittedExpression(element) && bindsName(element.name, text)
  )
}

/** The declaration of `name` among one scope's statements, if it is there. */
function declarationIn(statements: Statements, name: string): ts.Node | undefined {
  for (const statement of statements) {
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations)
        if (bindsName(declaration.name, name)) return declaration
    } else if (
      (ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement) ||
        ts.isEnumDeclaration(statement)) &&
      statement.name?.text === name
    ) {
      return statement
    } else if (ts.isImportDeclaration(statement) && statement.importClause) {
      const clause = statement.importClause
      if (clause.name?.text === name) return clause
      const named = clause.namedBindings
      if (named && ts.isNamespaceImport(named) && named.name.text === name)
        return named
      if (named && ts.isNamedImports(named))
        for (const element of named.elements)
          if (element.name.text === name) return element
    }
  }
  return undefined
}

/** The nearest declaration `id` refers to, walking out through its scopes. */
function resolveBinding(id: ts.Identifier): ts.Node | undefined {
  const name = id.text
  let scope: ts.Node | undefined = id.parent
  while (scope) {
    if (ts.isFunctionLike(scope))
      for (const parameter of scope.parameters)
        if (bindsName(parameter.name, name)) return parameter
    if (
      (ts.isForStatement(scope) ||
        ts.isForOfStatement(scope) ||
        ts.isForInStatement(scope)) &&
      scope.initializer &&
      ts.isVariableDeclarationList(scope.initializer)
    )
      for (const declaration of scope.initializer.declarations)
        if (bindsName(declaration.name, name)) return declaration
    if (
      ts.isCatchClause(scope) &&
      scope.variableDeclaration &&
      bindsName(scope.variableDeclaration.name, name)
    )
      return scope.variableDeclaration
    if (
      ts.isBlock(scope) ||
      ts.isSourceFile(scope) ||
      ts.isModuleBlock(scope) ||
      ts.isCaseClause(scope) ||
      ts.isDefaultClause(scope)
    ) {
      const found = declarationIn(scope.statements, name)
      if (found) return found
    }
    scope = scope.parent as ts.Node | undefined
  }
  return undefined
}

/** The initializer of the `const` that `id` resolves to, if it resolves to one. */
function constInitializer(id: ts.Identifier): ts.Expression | undefined {
  const declaration = resolveBinding(id)
  if (
    declaration &&
    ts.isVariableDeclaration(declaration) &&
    ts.isIdentifier(declaration.name) &&
    ts.isVariableDeclarationList(declaration.parent) &&
    (declaration.parent.flags & ts.NodeFlags.Const) !== 0
  )
    return declaration.initializer
  return undefined
}

/** `id` is the shared escapeRegExp, imported from an `escape-regexp` module. */
function isHelper(node: ts.Expression): boolean {
  const id = unwrap(node)
  if (!ts.isIdentifier(id) || id.text !== HELPER) return false
  const declaration = resolveBinding(id)
  if (!declaration || !ts.isImportSpecifier(declaration)) return false
  if ((declaration.propertyName ?? declaration.name).text !== HELPER) return false
  const importDeclaration = declaration.parent.parent.parent
  return (
    ts.isImportDeclaration(importDeclaration) &&
    ts.isStringLiteral(importDeclaration.moduleSpecifier) &&
    HELPER_MODULE.test(importDeclaration.moduleSpecifier.text)
  )
}

function isRegExpCallee(node: ts.Expression): boolean {
  const callee = unwrap(node)
  if (ts.isIdentifier(callee)) return callee.text === 'RegExp'
  return (
    ts.isPropertyAccessExpression(callee) &&
    callee.name.text === 'RegExp' &&
    ts.isIdentifier(callee.expression) &&
    callee.expression.text === 'globalThis'
  )
}

/** A RegExp value: a regex literal, a RegExp construction, or a const bound to one. */
function isRegexValue(node: ts.Expression, path: Set<ts.Node>): boolean {
  const expression = unwrap(node)
  if (ts.isRegularExpressionLiteral(expression)) return true
  if (
    (ts.isNewExpression(expression) || ts.isCallExpression(expression)) &&
    isRegExpCallee(expression.expression)
  )
    return true
  if (!ts.isIdentifier(expression)) return false
  const initializer = constInitializer(expression)
  if (!initializer || path.has(initializer)) return false
  path.add(initializer)
  const accepted = isRegexValue(initializer, path)
  path.delete(initializer)
  return accepted
}

function isStringRaw(tag: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(tag) &&
    tag.name.text === 'raw' &&
    ts.isIdentifier(tag.expression) &&
    tag.expression.text === 'String'
  )
}

/** `list.map(escapeRegExp).join(<accepted>)`. */
function isEscapedJoin(call: ts.CallExpression, path: Set<ts.Node>): boolean {
  const join = unwrap(call.expression)
  if (!ts.isPropertyAccessExpression(join) || join.name.text !== 'join') return false
  const [separator, ...rest] = call.arguments
  if (rest.length > 0) return false
  if (separator && !isAccepted(separator, path)) return false
  const mapCall = unwrap(join.expression)
  if (!ts.isCallExpression(mapCall)) return false
  const map = unwrap(mapCall.expression)
  const [mapper, ...extra] = mapCall.arguments
  return (
    ts.isPropertyAccessExpression(map) &&
    map.name.text === 'map' &&
    extra.length === 0 &&
    mapper !== undefined &&
    isHelper(mapper)
  )
}

/** The pattern piece is a literal, an escaped value, or a constant pattern. */
function isAccepted(node: ts.Expression, path: Set<ts.Node>): boolean {
  const expression = unwrap(node)
  if (
    ts.isStringLiteral(expression) ||
    ts.isNoSubstitutionTemplateLiteral(expression) ||
    ts.isNumericLiteral(expression)
  )
    return true
  if (ts.isTemplateExpression(expression))
    return expression.templateSpans.every(span => isAccepted(span.expression, path))
  if (ts.isTaggedTemplateExpression(expression)) {
    if (!isStringRaw(expression.tag)) return false
    const template = expression.template
    return (
      ts.isNoSubstitutionTemplateLiteral(template) ||
      template.templateSpans.every(span => isAccepted(span.expression, path))
    )
  }
  if (
    ts.isBinaryExpression(expression) &&
    expression.operatorToken.kind === ts.SyntaxKind.PlusToken
  )
    return isAccepted(expression.left, path) && isAccepted(expression.right, path)
  if (ts.isConditionalExpression(expression))
    return isAccepted(expression.whenTrue, path) && isAccepted(expression.whenFalse, path)
  if (ts.isCallExpression(expression)) {
    const [value, ...rest] = expression.arguments
    if (isHelper(expression.expression)) return value !== undefined && rest.length === 0
    return isEscapedJoin(expression, path)
  }
  if (ts.isPropertyAccessExpression(expression))
    return expression.name.text === 'source' && isRegexValue(expression.expression, path)
  if (!ts.isIdentifier(expression)) return false
  const initializer = constInitializer(expression)
  if (!initializer || path.has(initializer)) return false
  path.add(initializer)
  const accepted = isAccepted(initializer, path)
  path.delete(initializer)
  return accepted
}

/** Every RegExp construction in `source`, and the lines whose pattern interpolates a raw value. */
export function auditRegExpPatterns(source: string, fileName: string): PatternAudit {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(fileName)
  )
  const audit: PatternAudit = { constructions: 0, raw: [] }
  const visit = (node: ts.Node): void => {
    if (
      (ts.isNewExpression(node) || ts.isCallExpression(node)) &&
      isRegExpCallee(node.expression)
    ) {
      audit.constructions++
      const pattern = node.arguments?.[0]
      if (
        pattern !== undefined &&
        !isAccepted(pattern, new Set()) &&
        !isRegexValue(pattern, new Set())
      )
        audit.raw.push(file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return audit
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : listSourceFiles(path)
    return SOURCE_FILE.test(entry.name) ? [path] : []
  })
}

const HOME_IMPORT = "import { escapeRegExp } from '../lib/escape-regexp'\n"

function selftest(): void {
  const planted: Array<[string, string]> = [
    ['alert #186: a folder name interpolated raw', 'const comp = find()\nnew RegExp(`\\\\b${comp.name}\\\\b`)'],
    [
      'alert #200: `$` escaped alone',
      "function f(ident: string) {\n  return new RegExp(`\\\\bconst\\\\s+${ident.replace(/\\$/g, '\\\\$')}\\\\s*=`)\n}",
    ],
    [
      'alert #202: four characters escaped',
      "function f(action: string) {\n  return new RegExp(`(const|function)\\\\s+${action.replace(/[(').]/g, '\\\\$&')}`)\n}",
    ],
    [
      'a parameter concatenated',
      "function f(element: string) {\n  return new RegExp('[\\\\s>~+]' + element + '(?![\\\\w-])')\n}",
    ],
    [
      'a local fork of the escape',
      "const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')\nexport const f = (tag: string) => new RegExp(`<${escapeRe(tag)}`)",
    ],
    [
      'a local function named escapeRegExp',
      "function escapeRegExp(s: string) { return s.replace(/\\$/g, '\\\\$') }\nexport const f = (x: string) => new RegExp(escapeRegExp(x))",
    ],
    ['an unescaped join', "const TAGS = ['a', 'b']\nnew RegExp(`<(${TAGS.join('|')})`)"],
    ['a let binding', "let word = 'x'\nword = read()\nnew RegExp(word)"],
    ['RegExp called without new', 'RegExp(`${input}+`)'],
    [
      'a parameter shadowing a const',
      "const name = 'literal'\nexport function g(name: string) { return new RegExp(`\\\\b${name}`) }",
    ],
    [
      'a loop variable',
      "for (const token of TOKENS) new RegExp(`${token}\\\\s*:`, 'g')",
    ],
    ['`.source` of something that is no regex', 'const opts = { source: input }\nnew RegExp(opts.source)'],
    [
      'an escaped value inside a const pattern that also holds a raw one',
      HOME_IMPORT +
        'export function f(a: string, b: string) {\n  const src = `${escapeRegExp(a)}|${b}`\n  return new RegExp(src)\n}',
    ],
  ]
  for (const [name, source] of planted)
    assert.deepEqual(auditRegExpPatterns(source, 'planted.ts').raw.length, 1, `missed: ${name}`)

  const clean: Array<[string, string]> = [
    [
      'an escaped value',
      HOME_IMPORT + 'export const f = (name: string) => new RegExp(`\\\\b${escapeRegExp(name)}\\\\b`)',
    ],
    [
      'an escaped value bound to a const first',
      HOME_IMPORT + 'export function f(tag: string) {\n  const t = escapeRegExp(tag)\n  return new RegExp(`</${t}\\\\s*>`, \'g\')\n}',
    ],
    [
      'an escaped alternation',
      HOME_IMPORT + "const TAGS = ['a', 'b']\nnew RegExp(`<(${TAGS.map(escapeRegExp).join('|')})`)",
    ],
    [
      'an escaped alternation in a const pattern chain',
      HOME_IMPORT +
        "const FNS = ['mdToHtml']\nconst CALL = `(?:${FNS.map(escapeRegExp).join('|')})\\\\s*\\\\(`\nnew RegExp(`\\\\b${CALL}`)",
    ],
    [
      'a constant pattern string',
      'const MESSAGE_READ = String.raw`\\s*\\??\\.message\\b`\nnew RegExp(String.raw`\\b(?:error|err)${MESSAGE_READ}`)',
    ],
    [
      'a constant built by concatenating literals',
      "const RAW = 'mkd' + 'temp'\nnew RegExp(String.raw`\\b${RAW}(?:Sync)?\\s*\\(`, 'g')",
    ],
    ['a const pattern used twice', "const X = 'ab'\nnew RegExp(`${X}|${X}`)"],
    ['a regex literal source', "new RegExp(/a+/.source + 'b')"],
    ['a const regex source', 'const WORD = /\\w+/\nnew RegExp(`^${WORD.source}$`, `u`)'],
    ['a regex value cloned', "const re = /x/g\nnew RegExp(re, 'y')"],
    ['literals only', "new RegExp('a+b', 'i')\nnew RegExp(`c+d`)"],
    ['a string literal in a template span', "new RegExp(`\\\\b${'disable'}\\\\b`, 'i')"],
    ['a literal conditional', "new RegExp(flag ? 'a' : 'b')"],
    ['the home imported with its extension', "import { escapeRegExp } from './lib/escape-regexp.ts'\nnew RegExp(escapeRegExp(x))"],
    ['a call in a comment or a string', '// new RegExp(`${raw}`)\nconst s = "new RegExp(`${raw}`)"'],
  ]
  for (const [name, source] of clean)
    assert.deepEqual(auditRegExpPatterns(source, 'clean.ts').raw, [], `flagged: ${name}`)
  console.log(
    `lint-regexp-escape selftest: ${planted.length} planted raw interpolations detected; ${clean.length} clean inputs pass`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const files = SCANNED_DIRS.flatMap(dir => listSourceFiles(join(ROOT, dir)))
    let raw = 0
    let constructions = 0
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      if (!text.includes('RegExp')) continue
      const path = relative(ROOT, file).replaceAll('\\', '/')
      const audit = auditRegExpPatterns(text, path)
      constructions += audit.constructions
      for (const line of audit.raw) {
        console.error(
          `${path}:${line}: a RegExp pattern interpolates a value that is not escaped: wrap a value meant literally in escapeRegExp() from scripts/lib/escape-regexp.ts, or pass a pattern as a regex's .source or a const pattern string`
        )
        raw++
      }
    }
    console.log(
      `lint-regexp-escape: ${raw} raw interpolation(s) across ${constructions} RegExp construction(s) in ${files.length} scripts and src files`
    )
    if (raw > 0) process.exit(1)
  }
}
