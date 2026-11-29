/**
 * SignatureField keeps its canvas and its signed/empty state in step with its
 * props:
 *  - a changed penColor / backgroundColor re-prepares the canvas (it used to
 *    apply only after a resize, because the setup effect ran once on mount);
 *  - an external value (edit mode, programmatic reset) sets the signed/empty
 *    state, which drives data-signed, the placeholder and the Clear button;
 *  - a colour change never re-syncs the canvas to the value prop (that would
 *    resurrect a signature the user cleared, or drop one they drew, while the
 *    signed/empty state said otherwise), and an image that finishes loading
 *    after a later canvas reset is never drawn.
 *
 * happy-dom has no 2D canvas, image decoding or resize events, so the test
 * supplies recording stand-ins: getContext returns a context that records its
 * styles and what the canvas currently shows (`content`: '' after a clear, the
 * data-URL after a drawImage, 'stroke' after a pen stroke); Image loads only
 * when the test flushes it (in either order); ResizeObserver fires on demand.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

type RecordingContext = {
  strokeStyle: string
  fillStyle: string
  fills: string[]
  content: string
  /** What the canvas shows, bottom to top, since the last clear: image srcs and 'ink'. */
  layers: string[]
  /** The layers at each toDataURL call: what each captured value contains. */
  captures: string[][]
  /** The stroke colour of every stroke() call, oldest first. */
  inkColors: string[]
  [method: string]: unknown
}
const contexts = new WeakMap<HTMLCanvasElement, RecordingContext>()
function recordingContext(): RecordingContext {
  const ctx: RecordingContext = {
    strokeStyle: '',
    fillStyle: '',
    fills: [],
    content: '',
    layers: [],
    captures: [],
    inkColors: [],
    setTransform() {},
    fillRect() {
      ctx.fills.push(ctx.fillStyle)
      ctx.content = ''
      ctx.layers = []
    },
    drawImage(image: FakeImage) {
      ctx.content = image.src
      // The component draws a captured PNG, which is opaque (it holds the
      // background), over the whole canvas: it covers everything beneath.
      ctx.layers = [image.src]
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {
      ctx.content = 'stroke'
      ctx.inkColors.push(ctx.strokeStyle)
      if (ctx.layers.at(-1) !== 'ink') ctx.layers.push('ink')
    },
  }
  return ctx
}
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
  configurable: true,
  value(this: HTMLCanvasElement) {
    let ctx = contexts.get(this)
    if (!ctx) {
      ctx = recordingContext()
      contexts.set(this, ctx)
    }
    return ctx
  },
})
const STROKE_PNG = 'data:image/png;base64,STROKE'
Object.defineProperty(HTMLCanvasElement.prototype, 'toDataURL', {
  configurable: true,
  value(this: HTMLCanvasElement) {
    const ctx = contexts.get(this)
    ctx?.captures.push([...ctx.layers])
    return STROKE_PNG
  },
})

/** Image whose load the test controls: it "loads" only on flushImages(). */
const pendingImages: FakeImage[] = []
class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  #src = ''
  get src(): string {
    return this.#src
  }
  set src(value: string) {
    this.#src = value
    pendingImages.push(this)
  }
}
Object.assign(globalThis, { Image: FakeImage })

/** ResizeObserver the test fires on demand. */
const observers = new Set<FakeResizeObserver>()
class FakeResizeObserver {
  constructor(private readonly callback: () => void) {}
  observe(): void {
    observers.add(this)
  }
  disconnect(): void {
    observers.delete(this)
  }
  fire(): void {
    this.callback()
  }
}
Object.assign(globalThis, { ResizeObserver: FakeResizeObserver })

const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: SignatureField } =
  await import('../../src/components/Field/Signature')
import type { SignatureFieldProps } from '../../src/components/Field/Signature'

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
  pendingImages.length = 0
  observers.clear()
})
afterAll(async () => GlobalRegistrator.unregister())

async function render(props: SignatureFieldProps): Promise<void> {
  if (!host) {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  }
  await act(async () => root!.render(createElement(SignatureField, props)))
}
function canvas(): HTMLCanvasElement {
  const found = host!.querySelector('canvas')
  expect(found).not.toBeNull()
  return found!
}
function canvasContext(): RecordingContext {
  return contexts.get(canvas())!
}
/** Finish every pending image load, oldest first or newest first. */
async function flushImages(order: 'oldest-first' | 'newest-first' = 'oldest-first') {
  const batch = pendingImages.splice(0)
  if (order === 'newest-first') batch.reverse()
  await act(async () => batch.forEach(image => image.onload?.()))
}
/** Fail every pending image load (a corrupt, truncated or blocked data-URL). */
async function failImages() {
  const batch = pendingImages.splice(0)
  await act(async () => batch.forEach(image => image.onerror?.()))
}
async function resize(): Promise<void> {
  await act(async () => observers.forEach(observer => observer.fire()))
}
async function pointer(type: string, x: number, y: number): Promise<void> {
  const EventCtor = (globalThis.PointerEvent ?? MouseEvent) as typeof MouseEvent
  await act(async () => {
    canvas().dispatchEvent(
      new EventCtor(type, { bubbles: true, clientX: x, clientY: y })
    )
  })
}
async function drawStroke(): Promise<void> {
  await pointer('pointerdown', 5, 5)
  await pointer('pointermove', 20, 20)
  await pointer('pointerup', 20, 20)
}
async function clickClear(): Promise<void> {
  await act(async () =>
    host!.querySelector<HTMLButtonElement>('button[data-action="clear"]')!.click()
  )
}
const signed = () => host!.querySelector('[data-signed]') !== null
const clearDisabled = () =>
  host!.querySelector<HTMLButtonElement>('button[data-action="clear"]')!
    .disabled
/** What the user sees must agree with the signed/empty state. */
function expectStateMatchesCanvas(): void {
  expect(signed()).toBe(canvasContext().content !== '')
  expect(clearDisabled()).toBe(canvasContext().content === '')
}

const SAVED = 'data:image/png;base64,SAVED'
const noop = () => {}

test('a changed pen colour is applied to the canvas without a resize', async () => {
  await render({ label: 'Signature', penColor: '#111111' })
  expect(canvasContext().strokeStyle).toBe('#111111')
  await render({ label: 'Signature', penColor: '#ff0000' })
  expect(canvasContext().strokeStyle).toBe('#ff0000')
})

test('a changed background colour repaints the canvas background', async () => {
  await render({ label: 'Signature', backgroundColor: '#ffffff' })
  expect(canvasContext().fills.at(-1)).toBe('#ffffff')
  await render({ label: 'Signature', backgroundColor: '#000000' })
  expect(canvasContext().fills.at(-1)).toBe('#000000')
})

test('an external value sets and clears the signed state', async () => {
  await render({ label: 'Signature', value: '' })
  expect(signed()).toBe(false)
  expect(clearDisabled()).toBe(true)

  await render({ label: 'Signature', value: 'data:image/png;base64,AAAA' })
  expect(signed()).toBe(true)
  expect(clearDisabled()).toBe(false)

  await render({ label: 'Signature', value: '' })
  expect(signed()).toBe(false)
  expect(clearDisabled()).toBe(true)
})

test('an initial edit value starts in the signed state', async () => {
  await render({ label: 'Signature', value: 'data:image/png;base64,AAAA' })
  expect(signed()).toBe(true)
  expect(clearDisabled()).toBe(false)
})

test('a colour change keeps a cleared signature cleared when the parent does not echo', async () => {
  await render({ label: 'Signature', value: SAVED, onChange: noop })
  await flushImages()
  expect(canvasContext().content).toBe(SAVED)
  expectStateMatchesCanvas()

  await clickClear()
  await flushImages()
  expect(canvasContext().content).toBe('')
  expectStateMatchesCanvas()

  await render({ label: 'Signature', value: SAVED, onChange: noop, penColor: '#ff0000' })
  await flushImages()
  expect(canvasContext().content).toBe('')
  expectStateMatchesCanvas()
})

test('a colour change keeps the signature the user drew (uncontrolled)', async () => {
  await render({ label: 'Signature' })
  await drawStroke()
  expect(signed()).toBe(true)

  await render({ label: 'Signature', penColor: '#ff0000' })
  await flushImages()
  await resize()
  await flushImages()
  expect(canvasContext().content).toBe(STROKE_PNG)
  expectStateMatchesCanvas()
})

test('a colour change and a reset in one render leave no stale signature', async () => {
  await render({ label: 'Signature', value: SAVED, onChange: noop })
  await flushImages()
  expect(canvasContext().content).toBe(SAVED)

  await render({ label: 'Signature', value: '', onChange: noop, penColor: '#ff0000' })
  await flushImages()
  expect(canvasContext().content).toBe('')
  expectStateMatchesCanvas()
})

test('an older image that finishes loading last is never drawn over a newer value', async () => {
  const NEWER = 'data:image/png;base64,NEWER'
  await render({ label: 'Signature', value: SAVED, onChange: noop })
  await render({ label: 'Signature', value: NEWER, onChange: noop })
  await flushImages('newest-first')
  expect(canvasContext().content).toBe(NEWER)
  expectStateMatchesCanvas()
})

test('a colour change mid-stroke never erases the stroke being drawn', async () => {
  await render({ label: 'Signature', penColor: '#111111' })
  await pointer('pointerdown', 5, 5)
  const fillsBefore = canvasContext().fills.length
  // The host changes the pen colour while the pointer is still down.
  await render({ label: 'Signature', penColor: '#ff0000' })
  expect(canvasContext().fills.length).toBe(fillsBefore)
  await pointer('pointermove', 20, 20)
  await pointer('pointerup', 20, 20)
  // Once the stroke ends, the canvas takes the new colour and keeps the ink.
  expect(canvasContext().strokeStyle).toBe('#ff0000')
  await flushImages()
  expect(canvasContext().content).toBe(STROKE_PNG)
  expectStateMatchesCanvas()
})

test('a value that arrives mid-stroke lands under the stroke, and the capture holds both', async () => {
  const NEWER = 'data:image/png;base64,NEWER'
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: SAVED, onChange })
  await flushImages()
  await pointer('pointerdown', 5, 5)
  // The host replaces the value (a refetch, a programmatic reset) while the
  // pointer is still down.
  await render({ label: 'Signature', value: NEWER, onChange })
  await pointer('pointermove', 20, 20)
  await pointer('pointerup', 20, 20)
  await flushImages()
  expect(canvasContext().layers).toEqual([NEWER, 'ink'])
  expect(emitted).toEqual([STROKE_PNG])
  expect(canvasContext().captures.at(-1)).toEqual([NEWER, 'ink'])
  expectStateMatchesCanvas()
})

test('a repaint still decoding when a stroke starts lands under the stroke, and the capture waits for it', async () => {
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: SAVED, onChange })
  await flushImages()
  // A resize clears the canvas and repaints the signature; the image is
  // still decoding when the user starts drawing.
  await resize()
  await drawStroke()
  await flushImages()
  expect(canvasContext().layers).toEqual([SAVED, 'ink'])
  expect(emitted).toEqual([STROKE_PNG])
  expect(canvasContext().captures.at(-1)).toEqual([SAVED, 'ink'])
  expectStateMatchesCanvas()
})

test('a stored signature that cannot be decoded is kept and flagged, and never blocks capture', async () => {
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: 'data:image/png;base64,BROKEN', onChange })
  await failImages()
  // The pad never erases a stored signature on its own (a strict img-src
  // policy would otherwise wipe every signature on edit): the value stays,
  // and the field says it cannot be shown.
  expect(emitted).toEqual([])
  expect(signed()).toBe(true)
  expect(host!.textContent).toContain('could not be shown')
  await drawStroke()
  expect(emitted).toEqual([STROKE_PNG])
  expect(host!.textContent).not.toContain('could not be shown')
  expectStateMatchesCanvas()
})

test('a capture waiting for a decoding image never fires in the middle of the next stroke', async () => {
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: SAVED, onChange })
  await flushImages()
  await resize()
  // Stroke A ends while the repaint decodes: its capture waits.
  await drawStroke()
  // Stroke B starts, and the image lands while it is being drawn.
  await pointer('pointerdown', 30, 30)
  await flushImages()
  expect(emitted).toEqual([])
  await pointer('pointermove', 40, 40)
  await pointer('pointerup', 40, 40)
  expect(emitted).toEqual([STROKE_PNG])
  expect(canvasContext().captures.at(-1)).toEqual([SAVED, 'ink'])
  expectStateMatchesCanvas()
})

test('ink waiting for a decoding image keeps the colour it was drawn in', async () => {
  await render({ label: 'Signature', value: SAVED, onChange: noop, penColor: '#111111' })
  await flushImages()
  await resize()
  await pointer('pointerdown', 5, 5)
  await render({ label: 'Signature', value: SAVED, onChange: noop, penColor: '#ff0000' })
  await pointer('pointermove', 20, 20)
  await pointer('pointerup', 20, 20)
  await flushImages()
  // Replayed over the base in the colour the user drew it in ...
  expect(canvasContext().inkColors.at(-1)).toBe('#111111')
  // ... while the next stroke uses the new colour.
  expect(canvasContext().strokeStyle).toBe('#ff0000')
})
