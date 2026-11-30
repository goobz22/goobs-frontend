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
 * of one block and the start of the next are the same count).
 */

/** A caret point: the top-level block, and the text before the point in it. */
interface CaretPoint {
  block: number
  offset: number
}

export interface Caret {
  start: CaretPoint
  end: CaretPoint
}

function pointIn(root: HTMLElement, container: Node, at: number): CaretPoint {
  if (container === root) {
    // Between blocks: the start of the block at that index.
    return { block: at, offset: 0 }
  }
  let block: Node = container
  while (block.parentNode && block.parentNode !== root) block = block.parentNode
  const before = document.createRange()
  before.selectNodeContents(block)
  before.setEnd(container, at)
  return {
    block: Array.prototype.indexOf.call(root.childNodes, block),
    offset: before.toString().length,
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
  }
}

function nodeAt(root: HTMLElement, point: CaretPoint): [Node, number] {
  const blocks = root.childNodes
  if (blocks.length === 0) return [root, 0]
  const block = blocks[Math.min(point.block, blocks.length - 1)]
  if (!block) return [root, 0]
  if (block.nodeType === Node.TEXT_NODE)
    return [block, Math.min(point.offset, block.textContent?.length ?? 0)]
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  let seen = 0
  let last: Node | null = null
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0
    if (seen + length >= point.offset) return [node, point.offset - seen]
    seen += length
    last = node
  }
  return last ? [last, last.textContent?.length ?? 0] : [block, 0]
}

/** Put the caret back at the same points of the rewritten `root`. */
export function placeCaret(root: HTMLElement, caret: Caret): void {
  const selection = window.getSelection()
  if (!selection) return
  const [startNode, startOffset] = nodeAt(root, caret.start)
  const [endNode, endOffset] = nodeAt(root, caret.end)
  const range = document.createRange()
  range.setStart(startNode, startOffset)
  range.setEnd(endNode, endOffset)
  selection.removeAllRanges()
  selection.addRange(range)
}

/** Replace `root`'s HTML, keeping a caret that was inside it. */
export function replaceKeepingCaret(root: HTMLElement, html: string): void {
  const caret = readCaret(root)
  root.innerHTML = html
  if (caret) placeCaret(root, caret)
}
