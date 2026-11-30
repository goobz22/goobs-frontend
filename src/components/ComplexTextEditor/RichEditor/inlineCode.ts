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
 * click on Code does. Each run of selected text between blocks gets its own
 * `<code>`: inline code never holds a block (code review round 34 of
 * goobs-frontend#87: text before and after a nested block shared one
 * `<code>`, which took the nested block in). A selection that reaches code
 * is code: Code removes it, and never nests code in code.
 */

/** The block elements a selection's text is grouped by. */
const BLOCK_SELECTOR =
  'p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, div, td, th, dd, dt'

/**
 * The `<code>` elements of `surface` the selection `range` reaches: the one
 * a caret is in, or every one a selection touches. Code shows pressed, and
 * removes them, when there is any.
 */
export function codesReached(surface: HTMLElement, range: Range): HTMLElement[] {
  const around = codeAround(surface, range.startContainer)
  return Array.from(surface.querySelectorAll('code')).filter(
    code => code === around || range.intersectsNode(code)
  )
}

/** The `<code>` element around `node` inside `surface`, if any. */
export function codeAround(
  surface: HTMLElement,
  node: Node | null
): HTMLElement | null {
  const element = node instanceof Element ? node : (node?.parentElement ?? null)
  const code = element?.closest('code') ?? null
  return code && code !== surface && surface.contains(code) ? code : null
}

/**
 * The selected text in runs, in document order: a run ends wherever a block
 * starts or ends between two pieces of text, so no run's range holds a block.
 */
function selectedRuns(surface: HTMLElement, range: Range): Range[] {
  const root = range.commonAncestorContainer
  const runs: Range[] = []
  let current: { range: Range; block: Element } | null = null
  const add = (text: Node) => {
    const part = document.createRange()
    part.selectNodeContents(text)
    if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0)
      part.setStart(range.startContainer, range.startOffset)
    if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0)
      part.setEnd(range.endContainer, range.endOffset)
    if (part.toString() === '') return
    const found = text.parentElement?.closest(BLOCK_SELECTOR)
    const block = found && surface.contains(found) ? found : surface
    if (current && current.block === block)
      current.range.setEnd(part.endContainer, part.endOffset)
    else {
      current = { range: part, block }
      runs.push(part)
    }
  }
  if (root.nodeType === Node.TEXT_NODE) {
    add(root)
    return runs
  }
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
  )
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    // A block between two pieces of text ends the run, even one with no
    // selected text of its own.
    if (node instanceof Element && node.matches(BLOCK_SELECTOR)) current = null
    else if (node.nodeType === Node.TEXT_NODE && range.intersectsNode(node))
      add(node)
  }
  return runs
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
 * Toggle inline code on `range` (a selection inside `surface`): unwrap every
 * code it reaches, or wrap each run of its text in `<code>`. The result stays
 * selected, so the toolbar shows it and a second click reverses it. A caret
 * outside code changes nothing: there is no text to format.
 */
export function toggleInlineCode(surface: HTMLElement, range: Range): void {
  const selection = window.getSelection()
  if (!selection) return
  const codes = codesReached(surface, range)
  if (codes.length > 0) {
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
  for (const part of selectedRuns(surface, range).reverse()) {
    const code = document.createElement('code')
    code.appendChild(part.extractContents())
    part.insertNode(code)
    wrapped.unshift(code)
  }
  const [first] = wrapped
  const last = wrapped[wrapped.length - 1]
  if (first && last) selectAcross(selection, first, last, true)
}
