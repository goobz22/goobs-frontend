/**
 * Inline code in the rich editor: Code wraps the selected text in `<code>`,
 * and a second click removes it.
 *
 * Code made the whole block holding the caret a `<pre>` (formatBlock), and a
 * second click did not undo it (code review round 33 of goobs-frontend#87).
 * The browser has no command for inline code, so the selected markup is
 * inserted again, wrapped in or unwrapped from `<code>`, through
 * `insertHTML`, which keeps the browser's undo. A selection across blocks
 * gets one `<code>` per block: inline code never holds a block.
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

/** Put `range` in the selection and replace it with `html`. */
function replaceRange(selection: Selection, range: Range, html: string): void {
  selection.removeAllRanges()
  selection.addRange(range)
  document.execCommand('insertHTML', false, html)
}

/** The selected part of each block the range reaches, in document order. */
function partsByBlock(surface: HTMLElement, range: Range): Range[] {
  const root = range.commonAncestorContainer
  const texts: Node[] =
    root.nodeType === Node.TEXT_NODE ? [root] : []
  if (root.nodeType !== Node.TEXT_NODE) {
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
 * Toggle inline code on `range` (a selection inside `surface`): unwrap the
 * code it starts in, or wrap each block's selected text in `<code>`. A caret
 * outside code changes nothing: there is no text to format.
 */
export function toggleInlineCode(surface: HTMLElement, range: Range): void {
  const selection = window.getSelection()
  if (!selection) return
  if (codeAround(surface, range.startContainer)) {
    const codes = Array.from(surface.querySelectorAll('code')).filter(
      code =>
        range.intersectsNode(code) || code.contains(range.startContainer)
    )
    // Last first: unwrapping one never moves the ones before it. Replacing a
    // whole <code> with its content kept the content inside it (the browser
    // puts a selection of an element's edges inside it), so each code's text
    // is selected and its formatting removed, as one undoable command.
    for (const code of codes.reverse()) {
      const inner = document.createRange()
      inner.selectNodeContents(code)
      selection.removeAllRanges()
      selection.addRange(inner)
      document.execCommand('removeFormat')
    }
    return
  }
  if (range.collapsed) return
  for (const part of partsByBlock(surface, range).reverse()) {
    const box = document.createElement('div')
    box.appendChild(part.cloneContents())
    replaceRange(selection, part, `<code>${box.innerHTML}</code>`)
  }
}
