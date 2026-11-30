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
 * (globals.viewport) runs at that size, as the Storybook toolbar applies it.
 *
 * Usage: bun scripts/test-story-plays.ts [path filter]
 *   e.g. bun scripts/test-story-plays.ts Popover
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { browserFixture, fixtureImport } from './browser-fixture'

const ROOT = resolve(import.meta.dir, '..')
const HANG_MS = 30_000
/** The canvas size for a story that declares no viewport. */
const DEFAULT_VIEWPORT = { width: 1280, height: 900 }
const filter = process.argv[2]

function listStories(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listStories(path)
    return entry.name.endsWith('.stories.tsx')
      ? [relative(ROOT, path).replaceAll('\\', '/')]
      : []
  })
}

const files = listStories(join(ROOT, 'src')).filter(
  file => !filter || file.includes(filter)
)
if (files.length === 0) throw new Error(`No story file matches "${filter}"`)

const fixture = await browserFixture(
  [
    `import { composeStories, setProjectAnnotations } from ${fixtureImport('node_modules/@storybook/react/dist/index.js')}`,
    `import preview from ${fixtureImport('.storybook/preview.tsx')}`,
    `import { MINIMAL_VIEWPORTS } from ${fixtureImport('node_modules/storybook/dist/viewport/index.js')}`,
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
    // A story's declared viewport (globals.viewport, Storybook 9+), resolved
    // against its viewport options over Storybook's defaults, the way the
    // Storybook toolbar applies it: a key, or '{width}-{height}' in px.
    `const pixels = size => /^\\d+(px)?$/.test(String(size)) ? parseInt(size, 10) : null`,
    `window.__viewports = all.map(({ id, story }) => {`,
    `  const global = story.globals?.viewport`,
    `  const state = typeof global === 'string' ? { value: global } : global`,
    `  if (!state?.value) return null`,
    `  const options = { ...MINIMAL_VIEWPORTS, ...story.parameters?.viewport?.options }`,
    `  const [w, h] = options[state.value]`,
    `    ? [options[state.value].styles.width, options[state.value].styles.height]`,
    `    : state.value.split('-')`,
    `  const size = [pixels(w), pixels(h)]`,
    `  if (size.includes(null)) throw new Error(id + ': viewport ' + JSON.stringify(state.value) + ' does not resolve to pixel sizes')`,
    `  const [width, height] = state.isRotated ? [size[1], size[0]] : size`,
    `  return { width, height }`,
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
  const viewports = (await fixture.page.evaluate('window.__viewports')) as ({
    width: number
    height: number
  } | null)[]
  for (const [index, id] of ids.entries()) {
    const before = fixture.errors.length
    let outcome: string
    try {
      await fixture.page.setViewportSize(viewports[index] ?? DEFAULT_VIEWPORT)
      await fixture.page.goto(`${fixture.url}/?story=${index}`)
      outcome = String(await fixture.page.evaluate('window.__run()'))
    } catch (error) {
      outcome = 'harness: ' + String(error).slice(0, 500)
    }
    if (outcome === 'ok' && fixture.errors.length > before)
      outcome = 'page error: ' + fixture.errors.slice(before).join(' | ')
    if (outcome === 'ok') continue
    failures.push(id)
    console.error(`FAIL ${id}\n  ${outcome.replaceAll('\n', '\n  ')}`)
  }
  finished = true
} finally {
  await fixture.close()
}
// A run that played nothing proves nothing, and neither does a story file
// whose source declares a play that the run did not collect (a Storybook
// upgrade that changed how composed stories carry `play`, say).
const collected = new Set(ids.map(id => id.slice(0, id.lastIndexOf(':'))))
const uncollected = files.filter(
  file =>
    /\bplay\s*:/.test(readFileSync(join(ROOT, file), 'utf8')) &&
    !collected.has(file)
)
for (const file of uncollected)
  console.error(`FAIL ${file}: declares a play, but none was collected`)
if (finished && ids.length === 0)
  console.error(`FAIL no story play was collected from ${files.length} story files`)
console.log(
  `${ids.length - failures.length}/${ids.length} story plays passed across ${files.length} story files`
)
process.exitCode =
  finished && ids.length > 0 && failures.length === 0 && uncollected.length === 0
    ? 0
    : 1
