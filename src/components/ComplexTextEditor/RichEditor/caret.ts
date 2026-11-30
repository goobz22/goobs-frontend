/**
 * Keep the caret across a rewrite of the rich editor's HTML.
 *
 * The editor replaces its content with the sanitized form whenever the two
 * differ (a browser command's output, a value from the host). Setting
 * `innerHTML` replaces every node, and the selection falls to the start of the
 * editor: after a Text Type or Alignment pick whose output the sanitizer
 * normalised, the caret jumped to the first block and the next command
 * formatted that block (code review round 21 of goobs-frontend#87, found by
 * the "block menus follow the caret" story).
 *
 * The sanitizer changes markup, not text, so a caret point is kept as the
 * top-level block it is in and the text before it inside that block. Counting
 * text across the whole editor would be ambiguous at a block boundary (the end
 * of one block and the start of the next are the same count). A point after
 * the last block is the end of that block (a select-all ends there), and a
 * rewrite that changed the number of blocks puts the caret at the end, never
 * in a block it was not in (code review round 22 of goobs-frontend#87).
 *
 * An element with no content that still takes a place in the line (a line
 * break, an image, a rule, a word-break point) counts as one place in that
 * count, like a character. A line break has no text, so a caret on a line
 * Shift+Enter started had the count of the end of the line above, came back
 * there, and the next character went on the wrong line (code review round 31
 * of goobs-frontend#87); a caret after an image came back in front of it the
 * same way (round 32).
 */

/** The elements that are one place each: no content, a place in the line. */
const PLACE_ELEMENTS = new Set(['BR', 'IMG', 'HR', 'WBR'])

/** Whether `node` is a place element (PLACE_ELEMENTS). */
const isPlaceElement = (node: Node) => PLACE_ELEMENTS.has(node.nodeName)

/** A caret point: the top-level block, and the places before the point in it. */
interface CaretPoint {
  block: number
  offset: number
}

export interface Caret {
  start: CaretPoint
  end: CaretPoint
  /** How many top-level blocks the editor had: the points index into them. */
  blocks: number
}

/** The places in `block`, in order: its text nodes and place elements. */
function placesIn(block: Node): TreeWalker {
  return document.createTreeWalker(
    block,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    {
      acceptNode: node =>
        node.nodeType === Node.TEXT_NODE || isPlaceElement(node)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP,
    }
  )
}

/** How many places `node` holds: its characters, or one for a place element. */
const placesOf = (node: Node) =>
  node.nodeType === Node.TEXT_NODE ? (node.textContent?.length ?? 0) : 1

function pointIn(root: HTMLElement, container: Node, at: number): CaretPoint {
  if (container === root) {
    // Between blocks: the start of the block at that index, or after the
    // last one, its end.
    return at < root.childNodes.length
      ? { block: at, offset: 0 }
      : { block: root.childNodes.length - 1, offset: Number.POSITIVE_INFINITY }
  }
  let block: Node = container
  while (block.parentNode && block.parentNode !== root) block = block.parentNode
  const before = document.createRange()
  before.selectNodeContents(block)
  before.setEnd(container, at)
  // The text before the point, and each place element before it.
  let elements = 0
  const walker = placesIn(block)
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    if (isPlaceElement(node) && before.intersectsNode(node)) elements++
  return {
    block: Array.prototype.indexOf.call(root.childNodes, block),
    offset: before.toString().length + elements,
  }
}

/** The caret in `root`, or null when the selection is not inside it. */
export function readCaret(root: HTMLElement): Caret | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer))
    return null
  return {
    start: pointIn(root, range.startContainer, range.startOffset),
    end: pointIn(root, range.endContainer, range.endOffset),
    blocks: root.childNodes.length,
  }
}

/** `node`'s index among its parent's children. */
const indexIn = (node: Node) =>
  node.parentNode
    ? Array.prototype.indexOf.call(node.parentNode.childNodes, node)
    : 0

function nodeAt(root: HTMLElement, point: CaretPoint): [Node, number] {
  const blocks = root.childNodes
  if (blocks.length === 0) return [root, 0]
  const block = blocks[Math.min(point.block, blocks.length - 1)]
  if (!block) return [root, 0]
  if (block.nodeType === Node.TEXT_NODE)
    return [block, Math.min(point.offset, block.textContent?.length ?? 0)]
  // A block that is itself one place (a rule): before it, or after it. A
  // point inside it is never shown (code review round 32 of
  // goobs-frontend#87: a point after a closing rule went into it).
  if (isPlaceElement(block))
    return [root, indexIn(block) + (point.offset > 0 ? 1 : 0)]
  // A point is in the text node that reaches it, or right after the place
  // element that does. A place element is never part of the text before it:
  // the point at the end of a line is in that text, before the break.
  const after = (node: Node): [Node, number] =>
    node.nodeType === Node.TEXT_NODE
      ? [node, node.textContent?.length ?? 0]
      : [node.parentNode ?? block, indexIn(node) + 1]
  const walker = placesIn(block)
  let seen = 0
  let last: Node | null = null
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const places = placesOf(node)
    if (seen + places >= point.offset)
      return node.nodeType === Node.TEXT_NODE
        ? [node, point.offset - seen]
        : seen === point.offset
          ? [node.parentNode ?? block, indexIn(node)]
          : after(node)
    seen += places
    last = node
  }
  return last ? after(last) : [block, 0]
}

/** Put the caret back at the same points of the rewritten `root`. */
export function placeCaret(root: HTMLElement, caret: Caret): void {
  const selection = window.getSelection()
  if (!selection) return
  // The blocks the points index into are gone: the end of the editor.
  const end: CaretPoint = {
    block: root.childNodes.length - 1,
    offset: Number.POSITIVE_INFINITY,
  }
  const same = root.childNodes.length === caret.blocks
  const [startNode, startOffset] = nodeAt(root, same ? caret.start : end)
  const [endNode, endOffset] = nodeAt(root, same ? caret.end : end)
  const range = document.createRange()
  range.setStart(startNode, startOffset)
  range.setEnd(endNode, endOffset)
  selection.removeAllRanges()
  selection.addRange(range)
}

/**
 * Replace `root`'s HTML, keeping a caret that was inside it. Returns whether
 * there was one: without it, nothing remembered about the old content (a saved
 * range, the menus' reading of it) describes the new content.
 */
export function replaceKeepingCaret(root: HTMLElement, html: string): boolean {
  const caret = readCaret(root)
  root.innerHTML = html
  if (caret) placeCaret(root, caret)
  return caret !== null
}

/**
 * Whether two HTML strings are the same markup once the browser has parsed
 * them. The sanitizer serializes some markup unlike the browser (`<br />` for
 * `<br>`, `text-align:center` for `text-align: center;`, a raw no-break space
 * for `&nbsp;`): a raw comparison called them different, and the editor
 * rewrote itself on every keystroke once a document held an empty line, a
 * double space or an aligned block, breaking the browser's undo and IME input
 * (code review round 23 of goobs-frontend#87). Both are parsed into an inert
 * template (no image loads, no scripts) and their style attributes rewritten
 * from the parsed declarations before the serializations are compared.
 */
export function sameMarkup(a: string, b: string): boolean {
  if (a === b) return true
  const canonical = (html: string) => {
    const template = document.createElement('template')
    template.innerHTML = html
    for (const element of template.content.querySelectorAll<HTMLElement>(
      '[style]'
    ))
      element.setAttribute('style', element.style.cssText)
    return template.innerHTML
  }
  return canonical(a) === canonical(b)
}
