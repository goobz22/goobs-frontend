/**
 * Inline code in the rich editor: Code wraps the selected text in `<code>`,
 * and a second click removes it.
 *
 * Code made the whole block holding the caret a `<pre>` (formatBlock), and a
 * second click did not undo it (code review round 33 of goobs-frontend#87).
 * The browser has no command for inline code, and `insertHTML` of the
 * selection wrapped in `<code>` drops the `<code>` whenever the selection
 * reaches the start or end of its block (Chrome), so the editor changes the
 * DOM itself: each block's selected part moves into a `<code>`, and a removed
 * `<code>` leaves its content in place, other formatting included. The
 * browser's Undo does not undo it (no browser command made it); a second
 * click on Code does. A selection across blocks gets one `<code>` per block:
 * inline code never holds a block.
 */

/** The block elements a selection's text is grouped by. */
const BLOCK_SELECTOR =
  'p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, div, td, th, dd, dt'

/** The `<code>` element around `node` inside `surface`, if any. */
export function codeAround(
  surface: HTMLElement,
  node: Node | null
): HTMLElement | null {
  const element = node instanceof Element ? node : (node?.parentElement ?? null)
  const code = element?.closest('code') ?? null
  return code && code !== surface && surface.contains(code) ? code : null
}

/** The selected part of each block the range reaches, in document order. */
function partsByBlock(surface: HTMLElement, range: Range): Range[] {
  const root = range.commonAncestorContainer
  const texts: Node[] = []
  if (root.nodeType === Node.TEXT_NODE) texts.push(root)
  else {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (range.intersectsNode(node)) texts.push(node)
  }
  const parts = new Map<Element, Range>()
  for (const text of texts) {
    const part = document.createRange()
    part.selectNodeContents(text)
    if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0)
      part.setStart(range.startContainer, range.startOffset)
    if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0)
      part.setEnd(range.endContainer, range.endOffset)
    if (part.toString() === '') continue
    const block = text.parentElement?.closest(BLOCK_SELECTOR)
    const key = block && surface.contains(block) ? block : surface
    const known = parts.get(key)
    if (known) known.setEnd(part.endContainer, part.endOffset)
    else parts.set(key, part)
  }
  return [...parts.values()]
}

/**
 * Select from `first` to `last`: their content when `inside` (the new code,
 * so the selection starts in it), else the nodes themselves.
 */
function selectAcross(
  selection: Selection,
  first: Node,
  last: Node,
  inside: boolean
): void {
  const range = document.createRange()
  if (inside) {
    range.setStart(first, 0)
    range.setEnd(last, last.childNodes.length)
  } else {
    range.setStartBefore(first)
    range.setEndAfter(last)
  }
  selection.removeAllRanges()
  selection.addRange(range)
}

/**
 * Toggle inline code on `range` (a selection inside `surface`): unwrap the
 * code it starts in (and any other code it reaches), or wrap each block's
 * selected text in `<code>`. The result stays selected, so the toolbar shows
 * it and a second click reverses it. A caret outside code changes nothing:
 * there is no text to format.
 */
export function toggleInlineCode(surface: HTMLElement, range: Range): void {
  const selection = window.getSelection()
  if (!selection) return
  if (codeAround(surface, range.startContainer)) {
    const codes = Array.from(surface.querySelectorAll('code')).filter(
      code => range.intersectsNode(code) || code.contains(range.startContainer)
    )
    const moved: Node[] = []
    for (const code of codes) {
      const children = Array.from(code.childNodes)
      code.replaceWith(...children)
      moved.push(...children)
    }
    const [first] = moved
    const last = moved[moved.length - 1]
    if (first && last) selectAcross(selection, first, last, false)
    return
  }
  if (range.collapsed) return
  // Last first: wrapping one part never moves the parts before it.
  const wrapped: HTMLElement[] = []
  for (const part of partsByBlock(surface, range).reverse()) {
    const code = document.createElement('code')
    code.appendChild(part.extractContents())
    part.insertNode(code)
    wrapped.unshift(code)
  }
  const [first] = wrapped
  const last = wrapped[wrapped.length - 1]
  if (first && last) selectAcross(selection, first, last, true)
}
