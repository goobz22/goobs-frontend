/**
 * Run the play function of every story in src in a real browser, the way
 * Storybook runs it: Storybook's portable-stories API (composeStories with the
 * project's .storybook/preview annotations; Story.run applies loaders,
 * decorators and args, renders, then plays).
 *
 * Why this exists (code review round 10 of goobs-frontend#87): the stories
 * carry 416 play functions, the library's interaction tests, and no gate ran
 * them. `test-storybook` needs a running Storybook server, so it was never
 * part of a check; only a handful of severity, attribution and contrast
 * stories ran, through their own scripts. A play that went stale or caught a
 * regression failed silently. This runs every one, and reds on any failure,
 * a page error, or a play that hangs (30 s). A story that declares a viewport
 * (globals.viewport) runs at that size, as the Storybook toolbar applies it;
 * one whose viewport does not resolve fails alone (scripts/story-viewport.ts).
 *
 * It also reds when it collected no play, and on any story file whose syntax
 * tree declares a play (a `play` property, method or assignment) that the run
 * did not collect: a run that played nothing proves nothing.
 *
 * Usage: bun scripts/test-story-plays.ts [path filter] | --selftest
 *   e.g. bun scripts/test-story-plays.ts Popover
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { browserFixture, fixtureImport } from './browser-fixture'
import { resolveStoryViewport, type ResolvedViewport } from './story-viewport'

const ROOT = resolve(import.meta.dir, '..')
const HANG_MS = 30_000
/** The canvas size for a story that declares no viewport. */
const DEFAULT_VIEWPORT = { width: 1280, height: 900 }

/** A property name's text, when it is a plain or quoted name. */
function nameText(name: ts.Node): string | undefined {
  return ts.isIdentifier(name) || ts.isStringLiteral(name)
    ? name.text
    : undefined
}

/**
 * Whether a story file's source declares a play: a `play` property, shorthand
 * property or method in an object literal, or a `Story.play = ...`
 * assignment. Read from the syntax tree, so `play:` in a comment, a string or
 * JSX text is not one.
 */
export function declaresPlay(source: string): boolean {
  const file = ts.createSourceFile(
    'story.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  let found = false
  const visit = (node: ts.Node): void => {
    if (found) return
    if (
      (ts.isPropertyAssignment(node) ||
        ts.isShorthandPropertyAssignment(node) ||
        ts.isMethodDeclaration(node)) &&
      nameText(node.name) === 'play'
    ) {
      found = true
      return
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.name.text === 'play'
    ) {
      found = true
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

function selftest(): void {
  const declares = [
    'export const A = { async play({ canvasElement }) { await check(canvasElement) } }',
    'export const B = { play: async ({ canvasElement }) => {} }',
    'const play = async () => {}\nexport const C = { play }',
    'export const D = {}\nD.play = async () => {}',
    "export const E = { 'play': async () => {} }",
  ]
  for (const source of declares)
    assert.equal(declaresPlay(source), true, `missed a play: ${source}`)
  const none = [
    '/** A story file with no plays: the play: step is not needed here. */\nexport const A = { args: {} }',
    '// play: added later\nexport const B = {}',
    "export const C = { name: 'play: none' }",
    'export const D = { render: () => <p>play: x</p> }',
    'const play = async () => {}\nexport const E = { args: { label: play.name } }',
  ]
  for (const source of none)
    assert.equal(declaresPlay(source), false, `not a play: ${source}`)

  const options = {
    mobile: { styles: { width: '375px', height: '667px' } },
    fluid: { styles: { width: '100%', height: '100%' } },
  }
  // No viewport declared: the runner's default size.
  const undeclared = [undefined, { value: undefined }]
  for (const viewport of undeclared)
    assert.equal(resolveStoryViewport(viewport, options), null)
  const sized: Array<[Parameters<typeof resolveStoryViewport>[0], ResolvedViewport]> = [
    ['mobile', { width: 375, height: 667 }],
    [{ value: 'mobile', isRotated: true }, { width: 667, height: 375 }],
    ['320-480', { width: 320, height: 480 }],
  ]
  for (const [viewport, size] of sized)
    assert.deepEqual(resolveStoryViewport(viewport, options), size)
  const unresolvable = ['fluid', '100pct-100pct', 'watch']
  for (const viewport of unresolvable)
    assert.ok(
      'error' in (resolveStoryViewport(viewport, options) ?? {}),
      `viewport ${viewport} must be an error, not a size`
    )
  console.log(
    `test-story-plays selftest: ${declares.length} play declarations found, ${none.length} non-plays passed; ${sized.length} viewports sized, ${undeclared.length} undeclared ones left at the default, ${unresolvable.length} unresolvable ones reported`
  )
}

function listStories(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listStories(path)
    return entry.name.endsWith('.stories.tsx')
      ? [relative(ROOT, path).replaceAll('\\', '/')]
      : []
  })
}

async function run(filter: string | undefined): Promise<void> {
  const files = listStories(join(ROOT, 'src')).filter(
    file => !filter || file.includes(filter)
  )
  if (files.length === 0) throw new Error(`No story file matches "${filter}"`)

  const fixture = await browserFixture(
    [
      `import { composeStories, setProjectAnnotations } from ${fixtureImport('node_modules/@storybook/react/dist/index.js')}`,
      `import preview from ${fixtureImport('.storybook/preview.tsx')}`,
      `import { MINIMAL_VIEWPORTS } from ${fixtureImport('node_modules/storybook/dist/viewport/index.js')}`,
      `import { resolveStoryViewport } from ${fixtureImport('scripts/story-viewport.ts')}`,
      ...files.map(
        (file, index) => `import * as file${index} from ${fixtureImport(file)}`
      ),
      `setProjectAnnotations([preview])`,
      `const files = ${JSON.stringify(files)}`,
      `const modules = [${files.map((_, index) => `file${index}`).join(', ')}]`,
      `const all = modules.flatMap((mod, fileIndex) => Object.entries(composeStories(mod))`,
      `  .filter(([, story]) => typeof story.play === 'function')`,
      `  .map(([name, story]) => ({ id: files[fileIndex] + ':' + name, story })))`,
      `window.__stories = all.map(entry => entry.id)`,
      // Each story's viewport on its own: a declaration that does not resolve
      // is that story's failure, never the whole run's.
      `window.__viewports = all.map(({ story }) => {`,
      `  try {`,
      `    return resolveStoryViewport(story.globals?.viewport, { ...MINIMAL_VIEWPORTS, ...story.parameters?.viewport?.options })`,
      `  } catch (error) {`,
      `    return { error: 'viewport: ' + String((error && error.message) || error) }`,
      `  }`,
      `})`,
      `const pick = all[Number(new URLSearchParams(location.search).get('story') ?? -1)]`,
      `if (pick) window.__run = () => Promise.race([`,
      `  pick.story.run({ canvasElement: document.getElementById('root') }).then(() => 'ok'),`,
      `  new Promise(done => setTimeout(() => done('hung for ${HANG_MS / 1000} s'), ${HANG_MS})),`,
      `]).catch(error => 'play rejected: ' + String((error && error.message) || error).slice(0, 1500))`,
    ].join('\n'),
    { viewport: DEFAULT_VIEWPORT }
  )

  const failures: string[] = []
  let ids: string[] = []
  let finished = false
  try {
    await fixture.page.goto(fixture.url + '/')
    ids = (await fixture.page.evaluate('window.__stories')) as string[]
    const viewports = (await fixture.page.evaluate(
      'window.__viewports'
    )) as ResolvedViewport[]
    for (const [index, id] of ids.entries()) {
      const before = fixture.errors.length
      const viewport = viewports[index] ?? null
      let outcome: string
      if (viewport && 'error' in viewport) {
        outcome = viewport.error
      } else {
        try {
          await fixture.page.setViewportSize(viewport ?? DEFAULT_VIEWPORT)
          await fixture.page.goto(`${fixture.url}/?story=${index}`)
          outcome = String(await fixture.page.evaluate('window.__run()'))
        } catch (error) {
          outcome = 'harness: ' + String(error).slice(0, 500)
        }
        if (outcome === 'ok' && fixture.errors.length > before)
          outcome = 'page error: ' + fixture.errors.slice(before).join(' | ')
      }
      if (outcome === 'ok') continue
      failures.push(id)
      console.error(`FAIL ${id}\n  ${outcome.replaceAll('\n', '\n  ')}`)
    }
    finished = true
  } finally {
    await fixture.close()
  }
  // A run that played nothing proves nothing, and neither does a story file
  // that declares a play the run did not collect (a Storybook upgrade that
  // changed how composed stories carry `play`, say).
  const collected = new Set(ids.map(id => id.slice(0, id.lastIndexOf(':'))))
  const uncollected = files.filter(
    file =>
      !collected.has(file) &&
      declaresPlay(readFileSync(join(ROOT, file), 'utf8'))
  )
  for (const file of uncollected)
    console.error(`FAIL ${file}: declares a play, but none was collected`)
  if (finished && ids.length === 0)
    console.error(
      `FAIL no story play was collected from ${files.length} story files`
    )
  console.log(
    `${ids.length - failures.length}/${ids.length} story plays passed across ${files.length} story files`
  )
  process.exitCode =
    finished &&
    ids.length > 0 &&
    failures.length === 0 &&
    uncollected.length === 0
      ? 0
      : 1
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) selftest()
  else await run(process.argv.slice(2).find(arg => !arg.startsWith('--')))
}
