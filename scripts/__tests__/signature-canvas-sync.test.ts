/**
 * SignatureField keeps its canvas and its signed/empty state in step with its
 * props:
 *  - a changed penColor / backgroundColor re-prepares the canvas (it used to
 *    apply only after a resize, because the setup effect ran once on mount);
 *  - an external value (edit mode, programmatic reset) sets the signed/empty
 *    state, which drives data-signed, the placeholder and the Clear button.
 *
 * happy-dom has no 2D canvas, so getContext returns a recording stand-in: the
 * oracle is the stroke and fill style the component last set on it.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

type RecordingContext = {
  strokeStyle: string
  fillStyle: string
  fills: string[]
  [method: string]: unknown
}
const contexts = new WeakMap<HTMLCanvasElement, RecordingContext>()
function recordingContext(): RecordingContext {
  const ctx: RecordingContext = {
    strokeStyle: '',
    fillStyle: '',
    fills: [],
    setTransform() {},
    fillRect() {
      ctx.fills.push(ctx.fillStyle)
    },
    drawImage() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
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
function canvasContext(): RecordingContext {
  const canvas = host!.querySelector('canvas')
  expect(canvas).not.toBeNull()
  return contexts.get(canvas!)!
}
const signed = () => host!.querySelector('[data-signed]') !== null
const clearDisabled = () =>
  host!.querySelector<HTMLButtonElement>('button[data-action="clear"]')!
    .disabled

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
