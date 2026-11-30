/**
 * A handler, or a write that settles, after a commit sees that commit's
 * values. The latest-ref copies were synced in a passive useEffect, which runs
 * after the commit (after paint), so for that window they still held the
 * previous render's values: an Escape pressed then called the old onClose, and
 * a write that settled then was told the form was still on the record it had
 * left (code review round 10 of goobs-frontend#87). useLatestRef syncs during
 * the commit; lint:latest-ref keeps every copy on it.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement, useLayoutEffect } = await import('react')
const { createRoot } = await import('react-dom/client')
const { useLatestRef } = await import('../../src/utils/useLatestRef')
const { default: Dialog } = await import('../../src/components/Dialog')

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(async () => GlobalRegistrator.unregister())

async function render(element: ReturnType<typeof createElement>) {
  if (!host) {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  }
  await act(async () => root!.render(element))
}

test('the latest value is visible to work that runs in the same commit', async () => {
  const seen: string[] = []
  function Probe({ value }: { value: string }) {
    const latest = useLatestRef(value)
    useLayoutEffect(() => {
      seen.push(latest.current)
    })
    return null
  }
  await render(createElement(Probe, { value: 'first' }))
  await render(createElement(Probe, { value: 'second' }))
  expect(seen).toEqual(['first', 'second'])
})

test('an Escape pressed in the commit that replaces onClose calls the new onClose', async () => {
  const closed: string[] = []
  function Host({ version }: { version: string }) {
    // A parent's layout effect runs after its children's, in the same commit.
    useLayoutEffect(() => {
      if (version === 'second')
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
        )
    })
    return createElement(Dialog, {
      open: true,
      onClose: () => closed.push(version),
      children: createElement('button', { type: 'button' }, 'Inside'),
    })
  }
  await render(createElement(Host, { version: 'first' }))
  await render(createElement(Host, { version: 'second' }))
  expect(closed).toEqual(['second'])
})
