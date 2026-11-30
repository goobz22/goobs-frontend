/**
 * An Escape pressed the moment a Popover opens closes it. The Escape listener
 * was registered 10 ms after opening (with the outside-click listener, whose
 * delay keeps the opening click from closing it), so an Escape in that window
 * was lost and the popover stayed open. Found by the story plays (code review
 * round 10 of goobs-frontend#87): three Popover plays pressed Escape right
 * after opening and failed. Escape cannot be the opening event, so it is
 * listened for at once; the outside-click listener keeps its delay.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: Popover } = await import('../../src/components/Popover')

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(async () => GlobalRegistrator.unregister())

async function renderOpenPopover(onClose: () => void) {
  host = document.createElement('div')
  document.body.appendChild(host)
  const anchor = document.createElement('button')
  document.body.appendChild(anchor)
  root = createRoot(host)
  await act(async () =>
    root!.render(
      createElement(Popover, {
        open: true,
        onClose,
        anchorEl: anchor,
        ariaLabel: 'Details',
        children: createElement('p', null, 'Popover body'),
      })
    )
  )
  return () => anchor.remove()
}

const escape = () =>
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
  )

test('an Escape pressed as soon as the popover opens closes it', async () => {
  let closes = 0
  const cleanup = await renderOpenPopover(() => closes++)
  try {
    // No timer has run since the open committed.
    escape()
    expect(closes).toBe(1)
  } finally {
    cleanup()
  }
})

test('the outside-click listener still waits a tick, so the opening click is not an outside click', async () => {
  let closes = 0
  const cleanup = await renderOpenPopover(() => closes++)
  try {
    document.body.click()
    expect(closes).toBe(0)
    await new Promise(resolve => setTimeout(resolve, 20))
    document.body.click()
    expect(closes).toBe(1)
  } finally {
    cleanup()
  }
})
