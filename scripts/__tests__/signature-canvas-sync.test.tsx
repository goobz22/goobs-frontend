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
import { unregisterDom } from './dom'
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
  /** Every drawImage call: its destination box. */
  drawn: { x: number; y: number; width: number; height: number }[]
  /** Every moveTo / lineTo point, oldest first. */
  path: [number, number][]
  /** Every path operation in order: begin, move x,y, line x,y, arc x,y, stroke, fill. */
  ops: string[]
  [method: string]: unknown
}
/** The canvas box getBoundingClientRect reports (happy-dom has no layout). */
const box = { width: 0, height: 0 }
Object.defineProperty(HTMLCanvasElement.prototype, "getBoundingClientRect", {
  configurable: true,
  value: () => ({ left: 0, top: 0, x: 0, y: 0, right: box.width, bottom: box.height, ...box }),
})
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
    drawn: [],
    path: [],
    ops: [],
    transforms: [],
    setTransform(...matrix: number[]) {
      ;(ctx.transforms as number[][]).push(matrix)
    },
    fillRect() {
      ctx.fills.push(ctx.fillStyle)
      ctx.content = ''
      ctx.layers = []
    },
    drawImage(image: FakeImage, x = 0, y = 0, width = 0, height = 0) {
      ctx.drawn.push({ x, y, width, height })
      ctx.content = image.src
      // The component draws a captured PNG, which is opaque (it holds the
      // background), over the whole canvas: it covers everything beneath.
      ctx.layers = [image.src]
    },
    beginPath() {
      ctx.ops.push('begin')
    },
    moveTo(x: number, y: number) {
      ctx.path.push([x, y])
      ctx.ops.push(`move ${x},${y}`)
    },
    lineTo(x: number, y: number) {
      ctx.path.push([x, y])
      ctx.ops.push(`line ${x},${y}`)
    },
    arc(x: number, y: number) {
      ctx.ops.push(`arc ${x},${y}`)
    },
    fill() {
      ctx.ops.push('fill')
      ctx.content = "stroke"
      ctx.inkColors.push(ctx.fillStyle)
      if (ctx.layers.at(-1) !== "ink") ctx.layers.push("ink")
    },
    stroke() {
      ctx.ops.push('stroke')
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
/** The pixel size of every captured canvas, oldest first. */
const captureSizes: [number, number][] = []
/** What each captured canvas showed, bottom to top, oldest capture first. */
const captureLayers: string[][] = []
/** The last transform of each captured canvas's context, oldest capture first. */
const captureTransforms: (number[] | undefined)[] = []
Object.defineProperty(HTMLCanvasElement.prototype, 'toDataURL', {
  configurable: true,
  value(this: HTMLCanvasElement) {
    captureSizes.push([this.width, this.height])
    const captured = contexts.get(this)
    captureLayers.push(captured ? [...captured.layers] : [])
    captureTransforms.push((captured?.transforms as number[][] | undefined)?.at(-1))
    const ctx = contexts.get(this)
    ctx?.captures.push([...ctx.layers])
    return STROKE_PNG
  },
})

/** Image whose load the test controls: it "loads" only on flushImages(). */
const pendingImages: FakeImage[] = []
class FakeImage {
  /** The decoded size; 0 until a test sets it (unknown). */
  naturalWidth = 0
  naturalHeight = 0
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
  box.width = 0
  box.height = 0
  captureSizes.length = 0
  captureLayers.length = 0
  captureTransforms.length = 0
})
afterAll(unregisterDom)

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
async function pointer(
  type: string,
  x: number,
  y: number,
  pointerId = 1
): Promise<void> {
  await act(async () => {
    canvas().dispatchEvent(
      new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId })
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

test('a stored signature that cannot be decoded is kept and flagged; only Clear replaces it', async () => {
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
  // A stroke does not replace a signature the pad cannot show: one stray tap
  // would save a dot over it (code review round 16 of goobs-frontend#87). The
  // note says to clear it first, and the pad holds to that.
  await drawStroke()
  expect(emitted).toEqual([])
  expect(signed()).toBe(true)
  expect(host!.textContent).toContain('could not be shown')
  // Clear, then sign: captured as usual.
  await clickClear()
  await drawStroke()
  expect(emitted).toEqual(['', STROKE_PNG])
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

// ---------------------------------------------------------------------------
// Code review round 5 of goobs-frontend#87, and the multi-lens review.
// ---------------------------------------------------------------------------
const { default: Form } = await import('../../src/components/Form')
const { z } = await import('zod')

test('an unreadable stored signature is a visible note, announced once, never an error', async () => {
  await render({ label: 'Signature', value: 'data:image/png;base64,BROKEN', onChange: noop })
  await failImages()
  const note = host!.querySelector('[data-signature-notice="unreadable"]')
  expect(note?.textContent).toContain('could not be shown')
  // Described from the canvas, announced once by the persistent status region,
  // and not an error: the field is still signed and valid.
  expect(canvas().getAttribute('aria-describedby')?.split(' ')).toContain(note!.id)
  expect(host!.querySelector('[data-signature-status]')?.textContent).toContain(
    'could not be shown'
  )
  expect(canvas().hasAttribute('aria-invalid')).toBe(false)
  expect(host!.querySelector('[role="alert"]')).toBeNull()
})

test("an explicit error={false} still wins over the form engine's error", async () => {
  await act(async () => {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    root.render(
      <Form
        schema={z.object({ signature: z.string().min(1, 'Please sign') })}
        initialValues={{ signature: SAVED }}
        onSubmit={noop}
      >
        <SignatureField name="signature" label="Signature" error={false} />
      </Form>
    )
  })
  await flushImages()
  // Clearing touches the field; the schema now rejects the empty value.
  await clickClear()
  expect(host!.textContent).not.toContain('Please sign')
  expect(canvas().hasAttribute('aria-invalid')).toBe(false)
})

test('a tap draws a dot, and the captured signature holds it', async () => {
  const emitted: string[] = []
  await render({ label: 'Signature', onChange: value => emitted.push(value) })
  await pointer('pointerdown', 5, 5)
  await pointer('pointerup', 5, 5)
  expect(canvasContext().layers).toEqual(['ink'])
  expect(canvasContext().captures.at(-1)).toEqual(['ink'])
  expect(emitted).toEqual([STROKE_PNG])
  expectStateMatchesCanvas()
})

test('a second pointer never splits or ends the stroke in progress', async () => {
  const emitted: string[] = []
  await render({ label: 'Signature', onChange: value => emitted.push(value) })
  await pointer('pointerdown', 5, 5, 1)
  // A palm or second finger lands and lifts while the pen is still drawing.
  await pointer('pointerdown', 60, 60, 2)
  await pointer('pointermove', 20, 20, 1)
  await pointer('pointerup', 60, 60, 2)
  expect(emitted).toEqual([])
  const pathBefore = canvasContext().path.length
  await pointer('pointermove', 30, 30, 1)
  expect(canvasContext().path.length).toBe(pathBefore + 1)
  expect(canvasContext().path.at(-1)).toEqual([30, 30])
  await pointer('pointerup', 30, 30, 1)
  expect(emitted).toEqual([STROKE_PNG])
  // The second contact never became a stroke start.
  expect(canvasContext().path).not.toContainEqual([60, 60])
})

test('a cancelled pointer ends the stroke and captures it', async () => {
  const emitted: string[] = []
  await render({ label: 'Signature', onChange: value => emitted.push(value) })
  await pointer('pointerdown', 5, 5)
  await pointer('pointermove', 20, 20)
  await pointer('pointercancel', 20, 20)
  expect(emitted).toEqual([STROKE_PNG])
  expectStateMatchesCanvas()
})

test('a stored signature keeps its proportions on a pad of another shape', async () => {
  box.width = 200
  box.height = 100
  await render({ label: 'Signature', value: SAVED, onChange: noop })
  const image = pendingImages[0]!
  image.naturalWidth = 400
  image.naturalHeight = 100
  await flushImages()
  // 4:1 into 2:1: full width, half height, centred.
  expect(canvasContext().drawn.at(-1)).toEqual({ x: 0, y: 25, width: 200, height: 50 })
})

test('ink waiting for a decoding image stays on the signature when the pad resizes', async () => {
  box.width = 200
  box.height = 100
  await render({ label: 'Signature', value: SAVED, onChange: noop })
  pendingImages[0]!.naturalWidth = 200
  pendingImages[0]!.naturalHeight = 100
  await flushImages()
  await resize()
  // The stroke ends while the repaint decodes; then the pad doubles in size.
  await drawStroke()
  box.width = 400
  box.height = 200
  await resize()
  for (const image of pendingImages) {
    image.naturalWidth = 200
    image.naturalHeight = 100
  }
  await flushImages()
  expect(canvasContext().drawn.at(-1)).toEqual({ x: 0, y: 0, width: 400, height: 200 })
  // The replayed stroke is scaled with the signature it was drawn on.
  expect(canvasContext().path.slice(-2)).toEqual([
    [10, 10],
    [40, 40],
  ])
})

test('the pad reads as signed while ink is being drawn, even after a reset', async () => {
  await render({ label: 'Signature', value: SAVED, onChange: noop })
  await flushImages()
  await pointer('pointerdown', 5, 5)
  // The host resets the value while the pointer is still down.
  await render({ label: 'Signature', value: '', onChange: noop })
  expect(signed()).toBe(true)
  expect(clearDisabled()).toBe(false)
  expect(canvas().getAttribute('aria-label')).toContain('signature present')
  await pointer('pointermove', 20, 20)
  await pointer('pointerup', 20, 20)
  await flushImages()
  expect(signed()).toBe(true)
  expectStateMatchesCanvas()
})

test('the placeholder hides as soon as the first stroke starts', async () => {
  await render({ label: 'Signature', placeholder: 'Sign here' })
  expect(host!.textContent).toContain('Sign here')
  await pointer('pointerdown', 5, 5)
  expect(host!.textContent).not.toContain('Sign here')
})

test('a stroke whose end was lost never blocks the next stroke from the same pointer', async () => {
  const emitted: string[] = []
  await render({ label: 'Signature', onChange: value => emitted.push(value) })
  await pointer('pointerdown', 5, 5, 1)
  await pointer('pointermove', 20, 20, 1)
  // The pointerup never arrives (released outside the window, capture lost).
  await pointer('pointerdown', 50, 50, 1)
  // The lost stroke is finished, not swallowed, and the new one starts here.
  expect(emitted).toEqual([STROKE_PNG])
  await pointer('pointermove', 60, 60, 1)
  expect(canvasContext().path.slice(-2)).toEqual([
    [50, 50],
    [60, 60],
  ])
  await pointer('pointerup', 60, 60, 1)
  expect(emitted).toEqual([STROKE_PNG, STROKE_PNG])
})

test('losing pointer capture ends the stroke and captures it', async () => {
  const emitted: string[] = []
  await render({ label: 'Signature', onChange: value => emitted.push(value) })
  await pointer('pointerdown', 5, 5)
  await pointer('pointermove', 20, 20)
  await pointer('lostpointercapture', 20, 20)
  expect(emitted).toEqual([STROKE_PNG])
  expectStateMatchesCanvas()
})

// ---------------------------------------------------------------------------
// Code review round 6 of goobs-frontend#87.
// ---------------------------------------------------------------------------
/** Mount on a 200x100 pad with a stored 4:1 signature (placed at y 25..75). */
async function wideSignatureOnPad(onChange: (value: string) => void) {
  box.width = 200
  box.height = 100
  await render({ label: 'Signature', value: SAVED, onChange })
  for (const image of pendingImages) {
    image.naturalWidth = 400
    image.naturalHeight = 100
  }
  await flushImages()
}

test('a capture on a pad of another shape keeps the stored signature its own size', async () => {
  const emitted: string[] = []
  await wideSignatureOnPad(value => emitted.push(value))
  await pointer('pointerdown', 50, 40)
  await pointer('pointermove', 60, 45)
  await pointer('pointerup', 60, 45)
  expect(emitted).toEqual([STROKE_PNG])
  // The letterbox bars are not baked in: the capture is the signature's
  // placement only, at the stored image's own pixel size, so it never shrinks
  // on the next resize-and-sign ...
  expect(captureSizes.at(-1)).toEqual([400, 100])
  // ... and a repaint puts it back exactly where it was drawn.
  await resize()
  for (const image of pendingImages) {
    image.naturalWidth = 400
    image.naturalHeight = 100
  }
  await flushImages()
  expect(canvasContext().drawn.at(-1)).toEqual({ x: 0, y: 25, width: 200, height: 50 })
})

test('ink drawn outside the stored signature is kept in the capture', async () => {
  await wideSignatureOnPad(noop)
  await pointer('pointerdown', 50, 5)
  await pointer('pointermove', 60, 10)
  await pointer('pointerup', 60, 10)
  // Ink outside the stored image: the whole pad is the new signature, so a
  // repaint on this pad fills it and nothing moves.
  expect(captureSizes.at(-1)).toEqual([200, 100])
  await resize()
  for (const image of pendingImages) {
    image.naturalWidth = 200
    image.naturalHeight = 100
  }
  await flushImages()
  expect(canvasContext().drawn.at(-1)).toEqual({ x: 0, y: 0, width: 200, height: 100 })
})

test('a letterbox under a pixel is no letterbox: the whole pad is captured', async () => {
  box.width = 200
  box.height = 100
  await render({ label: 'Signature', value: SAVED, onChange: noop })
  for (const image of pendingImages) {
    image.naturalWidth = 401
    image.naturalHeight = 200
  }
  await flushImages()
  await drawStroke()
  expect(captureSizes.at(-1)).toEqual([200, 100])
})

test('an image that lands mid-stroke never rings the dot or bends the line', async () => {
  await render({ label: 'Signature', value: SAVED, onChange: noop })
  await flushImages()
  await resize()
  // The pen goes down while the repaint is still decoding ...
  await pointer('pointerdown', 5, 5)
  // ... the image lands under it ...
  await flushImages()
  // ... and the first move continues from the touch point, on a fresh path.
  await pointer('pointermove', 20, 20)
  const ops = canvasContext().ops
  const lineAt = ops.lastIndexOf('line 20,20')
  const beginAt = ops.lastIndexOf('begin', lineAt)
  expect(ops.slice(beginAt, lineAt + 2)).toEqual(['begin', 'move 5,5', 'line 20,20', 'stroke'])
})

test('a fresh signature still captures the whole pad', async () => {
  box.width = 200
  box.height = 100
  await render({ label: 'Signature', onChange: noop })
  await drawStroke()
  expect(captureSizes.at(-1)).toEqual([200, 100])
})

test('a field disabled mid-stroke never captures the stroke', async () => {
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', onChange })
  await pointer('pointerdown', 5, 5)
  await pointer('pointermove', 20, 20)
  // The form locks the field (it is submitting) while the pen is down.
  await render({ label: 'Signature', onChange, disabled: true })
  await pointer('pointerup', 20, 20)
  expect(emitted).toEqual([])
  expect(host!.textContent).not.toContain('Signature captured')
  // The dropped ink is gone from the pad.
  expect(canvasContext().layers).toEqual([])
  expect(signed()).toBe(false)
})

test('a capture waiting for a decoding image never fires once the field is disabled', async () => {
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: SAVED, onChange })
  await flushImages()
  await resize()
  // The stroke ends while the repaint decodes: its capture waits ...
  await drawStroke()
  // ... and the field is locked before the image lands.
  await render({ label: 'Signature', value: SAVED, onChange, disabled: true })
  await flushImages()
  await flushImages()
  expect(emitted).toEqual([])
  expect(canvasContext().layers).toEqual([SAVED])
})

// ---------------------------------------------------------------------------
// Code review round 8 of goobs-frontend#87.
// ---------------------------------------------------------------------------
test('ink at the edge of the stored signature is never cut off by the capture', async () => {
  await wideSignatureOnPad(noop)
  // The stored image spans y 25..75. A tap one pixel inside its top edge
  // leaves a dot whose ink reaches past that edge, so cropping to the image
  // would cut it: the whole pad is captured instead.
  await pointer('pointerdown', 100, 26)
  await pointer('pointerup', 100, 26)
  expect(captureSizes.at(-1)).toEqual([200, 100])
})

test('ink drawn on a small stored signature keeps the pad resolution', async () => {
  const own = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 2 })
  try {
    box.width = 200
    box.height = 100
    await render({ label: 'Signature', value: SAVED, onChange: noop })
    for (const image of pendingImages) {
      image.naturalWidth = 100
      image.naturalHeight = 25
    }
    await flushImages()
    await pointer('pointerdown', 50, 40)
    await pointer('pointermove', 60, 45)
    await pointer('pointerup', 60, 45)
    // The image sits at 200x50 CSS px, 400x100 device px: the capture keeps
    // every device pixel of the new ink, in the stored image's shape ...
    expect(captureSizes.at(-1)).toEqual([400, 100])
    // ... so a repaint still puts it back where it was drawn.
    await resize()
    for (const image of pendingImages) {
      image.naturalWidth = 400
      image.naturalHeight = 100
    }
    await flushImages()
    expect(canvasContext().drawn.at(-1)).toEqual({ x: 0, y: 25, width: 200, height: 50 })
  } finally {
    if (own) Object.defineProperty(window, 'devicePixelRatio', own)
    else Reflect.deleteProperty(window, 'devicePixelRatio')
  }
})

// ---------------------------------------------------------------------------
// Code review round 10 of goobs-frontend#87.
// ---------------------------------------------------------------------------
test('ink added to a stored signature is drawn onto the stored image, never a resampled copy of the pad', async () => {
  // A 400x100 stored image shown at 200x50 on the pad: the pad holds half its
  // pixels, so copying the pad into a 400x100 crop would blur it on every edit.
  await wideSignatureOnPad(noop)
  await pointer('pointerdown', 50, 40)
  await pointer('pointermove', 60, 45)
  await pointer('pointerup', 60, 45)
  expect(captureSizes.at(-1)).toEqual([400, 100])
  // The capture is the stored image itself, with the new ink on top ...
  expect(captureLayers.at(-1)).toEqual([SAVED, 'ink'])
  // ... drawn in the stored image's own pixels: pad (CSS px) to crop is x2,
  // and the image's top edge (y 25 on the pad) is the crop's y 0.
  expect(captureTransforms.at(-1)).toEqual([2, 0, 0, 2, -0, -50])
})

test('a second edit before any repaint builds on the first capture, never on the old image', async () => {
  await wideSignatureOnPad(noop)
  await pointer('pointerdown', 50, 40)
  await pointer('pointerup', 50, 40)
  await pointer('pointerdown', 120, 50)
  await pointer('pointerup', 120, 50)
  // The second capture starts from the first one's result (a canvas, not the
  // stored data-URL), so the first dot is not lost.
  expect(captureLayers).toHaveLength(2)
  expect(captureLayers.at(-1)?.[0]).not.toBe(SAVED)
  expect(captureLayers.at(-1)?.at(-1)).toBe('ink')
  expect(captureSizes.at(-1)).toEqual([400, 100])
})

// Code review round 11 of goobs-frontend#87: ink still waiting for its capture
// when a value arrives mid-stroke is the user's too, and survives with the
// stroke being drawn (it was dropped: only the last stroke was kept).
test('a value that arrives mid-stroke keeps the earlier stroke still waiting for its capture', async () => {
  const NEWER = 'data:image/png;base64,NEWER'
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: SAVED, onChange })
  await flushImages()
  // A repaint is still decoding: stroke 1 ends and waits for it to land.
  await resize()
  await drawStroke()
  expect(emitted).toEqual([])
  // Stroke 2 starts, and the host sends a new value while it is drawn.
  await pointer('pointerdown', 40, 40)
  await render({ label: 'Signature', value: NEWER, onChange })
  await pointer('pointermove', 60, 60)
  await pointer('pointerup', 60, 60)
  const replayFrom = canvasContext().ops.length
  await flushImages()
  // The repaint over the new value replays both strokes, and captures them.
  const replay = canvasContext().ops.slice(replayFrom)
  expect(replay).toContain('move 5,5')
  expect(replay).toContain('move 40,40')
  expect(emitted).toEqual([STROKE_PNG])
  expect(canvasContext().captures.at(-1)).toEqual([NEWER, 'ink'])
  expectStateMatchesCanvas()
})

// Code review round 12 of goobs-frontend#87: ink waiting for its capture
// survives a new value that arrives before the capture, as a stroke being
// drawn does (the value sync wiped it, and it was never emitted).
test('ink waiting for its capture survives a new value, and is captured over it', async () => {
  const NEWER = 'data:image/png;base64,NEWER'
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: SAVED, onChange })
  await flushImages()
  // A repaint is still decoding: the stroke ends and waits for it.
  await resize()
  await drawStroke()
  expect(emitted).toEqual([])
  // The host sends a new value before the image lands (a refetch).
  await render({ label: 'Signature', value: NEWER, onChange })
  await flushImages()
  expect(emitted).toEqual([STROKE_PNG])
  expect(canvasContext().captures.at(-1)).toEqual([NEWER, 'ink'])
  expectStateMatchesCanvas()
})

test('ink waiting for its capture survives a reset, and is captured on the empty pad', async () => {
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: SAVED, onChange })
  await flushImages()
  await resize()
  await drawStroke()
  await render({ label: 'Signature', value: '', onChange })
  await flushImages()
  expect(emitted).toEqual([STROKE_PNG])
  expect(canvasContext().captures.at(-1)).toEqual(['ink'])
  expect(signed()).toBe(true)
  expectStateMatchesCanvas()
})

// Code review round 18 of goobs-frontend#87: ink drawn while the stored
// signature was still decoding was captured when the decode failed, so the
// background plus that ink replaced a signature the user never saw. Only
// Clear replaces an unreadable signature: the ink is dropped.
test('ink drawn while an unreadable stored signature loads is dropped when it fails', async () => {
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: 'data:image/png;base64,BROKEN', onChange })
  // The base is still decoding: the stroke waits for it to land.
  await drawStroke()
  expect(emitted).toEqual([])
  await failImages()
  expect(emitted).toEqual([])
  expect(signed()).toBe(true)
  expect(host!.textContent).toContain('could not be shown')
  expect(canvasContext().content).not.toContain('ink')
  // Clear, then sign: captured as usual.
  await clickClear()
  await drawStroke()
  expect(emitted).toEqual(['', STROKE_PNG])
  expectStateMatchesCanvas()
})

test('a stroke in progress when the stored signature fails to load is dropped', async () => {
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: 'data:image/png;base64,BROKEN', onChange })
  await pointer('pointerdown', 5, 5)
  await pointer('pointermove', 20, 20)
  await failImages()
  await pointer('pointermove', 30, 30)
  await pointer('pointerup', 30, 30)
  expect(emitted).toEqual([])
  expect(signed()).toBe(true)
  expect(canvasContext().content).not.toContain('ink')
})

// Post-commit review of 1cb64fc5 (round 18 of goobs-frontend#87): a value
// that arrived mid-stroke waits for the stroke's end. When the old stored
// image then failed to decode, the forced end of the stroke dropped that
// newer value: the pad said "could not be shown" over a form holding a
// readable signature. A waiting replacement makes the failure moot: it lands
// under the stroke at its end, as when nothing fails.
test('a value waiting for the stroke to end survives the old stored image failing to decode', async () => {
  const NEWER = 'data:image/png;base64,NEWER'
  const emitted: string[] = []
  const onChange = (value: string) => emitted.push(value)
  await render({ label: 'Signature', value: 'data:image/png;base64,BROKEN', onChange })
  await pointer('pointerdown', 5, 5)
  await render({ label: 'Signature', value: NEWER, onChange })
  await pointer('pointermove', 20, 20)
  await failImages()
  expect(host!.textContent).not.toContain('could not be shown')
  await pointer('pointerup', 20, 20)
  await flushImages()
  expect(canvasContext().layers).toEqual([NEWER, 'ink'])
  expect(emitted).toEqual([STROKE_PNG])
  expect(canvasContext().captures.at(-1)).toEqual([NEWER, 'ink'])
  expect(host!.textContent).not.toContain('could not be shown')
  expectStateMatchesCanvas()
})
