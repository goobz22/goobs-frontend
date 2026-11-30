/**
 * The rich editor's surface keeps its caret and its content across rewrites
 * and remounts (code review round 22 of goobs-frontend#87).
 *
 * - RichEditor/caret.ts keeps a selection across a sanitizing rewrite as a
 *   top-level block plus the text before the point in it. A selection that
 *   ended after the last block (a select-all) was restored as ending at that
 *   block's START, so a command after select-all lost the last block; and a
 *   rewrite that changed the number of top-level blocks put every later
 *   point in the wrong block.
 * - The surface renders its first value once (React never rewrites it, so
 *   typing keeps the caret, round 21); later values reach it through an
 *   effect keyed on the value. A surface that remounts (accordion mode
 *   toggled) showed that first value again, and the next keystroke wrote it
 *   back over the user's text.
 *
 * Run: bun test ./scripts/__tests__/rich-editor-caret.test.tsx
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act } = await import('react')
const { createRoot } = await import('react-dom/client')
const { replaceKeepingCaret } = await import(
  '../../src/components/ComplexTextEditor/RichEditor/caret'
)
const { default: RichTextEditor } = await import(
  '../../src/components/ComplexTextEditor/RichEditor'
)

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
  window.getSelection()?.removeAllRanges()
})
afterAll(unregisterDom)

function surfaceWith(html: string): HTMLDivElement {
  host = document.createElement('div')
  host.innerHTML = html
  document.body.appendChild(host)
  return host
}

function select(
  start: [Node, number],
  end: [Node, number] = start
): void {
  const range = document.createRange()
  range.setStart(...start)
  range.setEnd(...end)
  const selection = window.getSelection()!
  selection.removeAllRanges()
  selection.addRange(range)
}

test('a select-all survives a rewrite whole, last block included', () => {
  const surface = surfaceWith('<p>One</p><p>Two</p>')
  select([surface, 0], [surface, surface.childNodes.length])
  replaceKeepingCaret(surface, '<p>One</p><p>Two</p>')
  expect(window.getSelection()!.toString()).toBe('OneTwo')
})

test('a caret in a block survives a rewrite that keeps the blocks', () => {
  const surface = surfaceWith('<p>One</p><p>Two</p>')
  select([surface.childNodes[1]!.firstChild!, 1])
  replaceKeepingCaret(surface, '<p>One</p><p>Two</p>')
  const selection = window.getSelection()!
  expect(selection.anchorNode?.textContent).toBe('Two')
  expect(selection.anchorOffset).toBe(1)
})

test('a rewrite that changes the number of blocks puts the caret at the end', () => {
  const surface = surfaceWith('<p>A</p><p>B</p>')
  select([surface.childNodes[1]!.firstChild!, 1])
  // The sanitizer merged the blocks: block 1 no longer exists, and block 0
  // is not where the caret was. The end is the honest place.
  replaceKeepingCaret(surface, '<p>AB</p>')
  const selection = window.getSelection()!
  expect(selection.anchorNode?.textContent).toBe('AB')
  expect(selection.anchorOffset).toBe(2)
})

test('a surface that remounts shows the current value, not the first', async () => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  const render = (value: string, accordionMode: boolean) =>
    act(async () =>
      root!.render(
        <RichTextEditor
          value={value}
          onChange={() => {}}
          ariaLabel="Notes"
          styles={{ accordionMode, accordionDefaultExpanded: true }}
        />
      )
    )
  const surface = () => host!.querySelector('[role="textbox"]')
  await render('<p>First</p>', false)
  await render('<p>Edited</p>', false)
  expect(surface()?.textContent).toBe('Edited')
  // Accordion mode wraps the surface: a new element.
  await render('<p>Edited</p>', true)
  expect(surface()?.textContent).toBe('Edited')
})

// A caret is kept as the text before it in its block, and a line break has no
// text: a caret on a line Shift+Enter started came back at the end of the line
// above, and the next character went there (code review round 31 of
// goobs-frontend#87). A <br> counts as one place, kept and restored alike.
// Each case types an X where the caret came back.
function typeAtCaret(): void {
  window.getSelection()!.getRangeAt(0).insertNode(document.createTextNode('X'))
}

for (const [name, html, at, expected] of [
  ['after a line break', '<p>abc<br><br></p>', (p: Node) => [p, 2], '<p>abc<br>X<br></p>'],
  ['after the last line break', '<p>abc<br><br></p>', (p: Node) => [p, 3], '<p>abc<br><br>X</p>'],
  ['at the end of the line above', '<p>abc<br><br></p>', (p: Node) => [p.firstChild!, 3], '<p>abcX<br><br></p>'],
  ['in text after a line break', '<p>abc<br>def</p>', (p: Node) => [p.lastChild!, 1], '<p>abc<br>dXef</p>'],
  ['at the start of text after a line break', '<p>abc<br>def</p>', (p: Node) => [p.lastChild!, 0], '<p>abc<br>Xdef</p>'],
  ['in a later block after a line break', '<p>x</p><p><b>a</b><br>b</p>', (p: Node) => [p.parentNode!.childNodes[1]!.lastChild!, 0], '<p>x</p><p><b>a</b><br>Xb</p>'],
] as const) {
  test(`a caret ${name} comes back on its own line`, () => {
    const surface = surfaceWith(html)
    select(at(surface.firstChild!) as [Node, number])
    replaceKeepingCaret(surface, html)
    typeAtCaret()
    expect(surface.innerHTML).toBe(expected)
  })
}

test('a caret before a block-opening line break stays before it', () => {
  const surface = surfaceWith('<p><br>abc</p>')
  select([surface.firstChild!, 0])
  replaceKeepingCaret(surface, '<p><br>abc</p>')
  typeAtCaret()
  expect(surface.innerHTML).toBe('<p>X<br>abc</p>')
})

test('a point after the last block ends after its last line break', () => {
  const surface = surfaceWith('<p>abc<br><br></p>')
  select([surface, 1])
  replaceKeepingCaret(surface, '<p>abc<br><br></p>')
  typeAtCaret()
  expect(surface.innerHTML).toBe('<p>abc<br><br>X</p>')
})

// Round 32 of the same review: an image (or a <wbr>) has no text either, so
// a caret after an image came back in front of it. Every element with no
// content that still takes a place in the line counts as one place, and a
// point after a rule that is a block of its own comes back after it.
test('a caret after an image comes back after it', () => {
  const surface = surfaceWith('<p>ab<img alt="i"></p>')
  select([surface.firstChild!, 2])
  replaceKeepingCaret(surface, '<p>ab<img alt="i"></p>')
  typeAtCaret()
  expect(surface.innerHTML).toBe('<p>ab<img alt="i">X</p>')
})

test('a caret between an image and text stays between them', () => {
  const surface = surfaceWith('<p><img alt="i">cd</p>')
  select([surface.firstChild!.lastChild!, 0])
  replaceKeepingCaret(surface, '<p><img alt="i">cd</p>')
  typeAtCaret()
  expect(surface.innerHTML).toBe('<p><img alt="i">Xcd</p>')
})

test('a point after a closing rule comes back after it', () => {
  const surface = surfaceWith('<p>a</p><hr>')
  select([surface, 2])
  replaceKeepingCaret(surface, '<p>a</p><hr>')
  typeAtCaret()
  expect(surface.innerHTML).toBe('<p>a</p><hr>X')
})

test('a point before a closing rule stays before it', () => {
  const surface = surfaceWith('<p>a</p><hr>')
  select([surface, 1])
  replaceKeepingCaret(surface, '<p>a</p><hr>')
  typeAtCaret()
  expect(surface.innerHTML).toBe('<p>a</p>X<hr>')
})
