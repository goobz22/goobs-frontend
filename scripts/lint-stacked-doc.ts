/**
 * A doc comment belongs to the declaration directly below it.
 *
 * The class (code review round 26 of goobs-frontend#87): new code inserted
 * between a doc comment and the declaration it documents left two doc
 * comments back to back, and the first one then documented the wrong thing
 * (SaveButton's spinner doc sat on DEFAULT_COMPLETED_LABEL, ShowTask's
 * LateCommentRefusal doc on memberName, useEditableField's hook doc on
 * WriteStart). A scan of the tree found two more: a stale second doc on
 * ShowTask's `variant` prop, and theme-default-resolution's CORE doc on
 * DESTRUCTURE_DEFAULT.
 *
 * This guard reds, printing file:line and always the files-scanned
 * denominator, on a doc comment (`/** ... *\/`) followed on the very next
 * line by another doc comment: the first is orphaned. A doc comment followed
 * by a blank line and then another (a file header above the first
 * declaration's doc) is not this pattern. It reads comment ranges from the
 * syntax tree, so a comment-like string is never taken for one.
 *
 * Usage: bun scripts/lint-stacked-doc.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import ts from 'typescript'

const ROOT = resolve(import.meta.dir, '..')
const SCANNED = /^(?:src|scripts|\.storybook)\/.*\.(?:ts|tsx|mts|cts)$/

const isDoc = (text: string, range: ts.CommentRange) =>
  range.kind === ts.SyntaxKind.MultiLineCommentTrivia &&
  text.startsWith('/**', range.pos) &&
  !text.startsWith('/**/', range.pos)

/** The 1-based lines of doc comments directly followed by another doc comment. */
export function findStackedDocs(text: string, fileName: string): number[] {
  const source = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
  const found = new Set<number>()
  const visit = (node: ts.Node) => {
    const ranges = ts.getLeadingCommentRanges(text, node.getFullStart()) ?? []
    for (let i = 0; i + 1 < ranges.length; i++) {
      const first = ranges[i]
      const second = ranges[i + 1]
      if (!first || !second) continue
      if (!isDoc(text, first) || !isDoc(text, second)) continue
      // Next line only: a blank line between them is a header and a doc.
      const between = text.slice(first.end, second.pos)
      if (between.split('\n').length !== 2 || between.trim() !== '') continue
      found.add(source.getLineAndCharacterOfPosition(first.pos).line + 1)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return [...found].sort((a, b) => a - b)
}

function selftest(): void {
  const planted: Array<[string, string, number[]]> = [
    [
      'a declaration inserted between a doc and its target',
      '/** The spinner. */\n/** The default. */\nconst A = 1\n\nconst Spinner = 2\n',
      [1],
    ],
    [
      'a multi-line doc stacked on another',
      'export const x = 1\n/**\n * Hook doc.\n */\n/**\n * Type doc.\n */\nexport interface T { a: string }\n',
      [2],
    ],
    [
      'a stale doc stacked on an interface member',
      'interface P {\n  /** Old words. */\n  /** New words. */\n  variant: string\n}\n',
      [2],
    ],
    [
      'stacked docs inside a function body',
      'function f() {\n  /** One. */\n  /** Two. */\n  const y = 2\n  return y\n}\n',
      [2],
    ],
  ]
  for (const [name, text, lines] of planted)
    assert.deepEqual(findStackedDocs(text, 'planted.ts'), lines, name)
  const clean: Array<[string, string]> = [
    ['one doc per declaration', '/** A. */\nconst a = 1\n/** B. */\nconst b = 2\n'],
    [
      'a file header, a blank line, then the first doc',
      '/**\n * File header.\n */\n\n/** First. */\nexport const a = 1\n',
    ],
    ['a line comment under a doc', '/** Doc. */\n// note\nconst a = 1\n'],
    ['an empty block comment', '/**/\n/** Doc. */\nconst a = 1\n'],
    [
      'a comment-like string',
      'const s = "/** a */\\n/** b */"\nconst t = `/** c */\n/** d */`\n',
    ],
    [
      'a doc in JSX',
      'export const C = () => (\n  <div>\n    {/** one */}\n    {/** two */}\n  </div>\n)\n',
    ],
  ]
  for (const [name, text] of clean)
    assert.deepEqual(
      findStackedDocs(text, name.includes('JSX') ? 'clean.tsx' : 'clean.ts'),
      [],
      name
    )
  console.log(
    `lint-stacked-doc selftest: ${planted.length} planted stacked doc comments detected; ${clean.length} clean inputs pass`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const files = execFileSync('git', ['ls-files', '-z'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split('\0')
      .filter(file => SCANNED.test(file))
    let count = 0
    for (const file of files) {
      const text = readFileSync(join(ROOT, file), 'utf8')
      for (const line of findStackedDocs(text, file)) {
        console.error(
          `${file}:${line}: a doc comment directly followed by another — the first documents nothing; move it to its declaration or delete it`
        )
        count++
      }
    }
    console.log(
      `lint-stacked-doc: ${count} stacked doc comment(s) across ${files.length} files`
    )
    if (count > 0) process.exit(1)
  }
}
