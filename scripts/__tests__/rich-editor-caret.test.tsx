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
afterAll(async () => GlobalRegistrator.unregister())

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
