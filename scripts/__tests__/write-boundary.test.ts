/**
 * useWriteBoundary: once the write succeeded, a problem in what follows it
 * (committing local state, closing the editor, logging history) is reported
 * as "saved, but ...", never as a failed save, and never escapes run() as an
 * unhandled rejection (code review round 7 of goobs-frontend#87).
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement, useLayoutEffect } = await import('react')
const { createRoot } = await import('react-dom/client')
const { useWriteBoundary } =
  await import('../../src/components/ProjectBoard/forms/ShowTask/useWriteBoundary')
type Boundary = ReturnType<typeof useWriteBoundary>

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

let boundary: Boundary | undefined
function Probe() {
  const current = useWriteBoundary('The task could not be saved.', 'record-1')
  // Handed out after each commit, never during render (a render that is
  // thrown away must not leak its value).
  useLayoutEffect(() => {
    boundary = current
  })
  return createElement('p', { role: 'alert' }, current.error ?? '')
}

test('a failure after a successful write is reported as saved-but, and run() resolves', async () => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Probe)))
  let settled = ''
  await act(async () => {
    settled = await boundary!
      .run(
        () => Promise.resolve(),
        () => {
          throw new Error('History row is malformed')
        }
      )
      .then(
        () => 'resolved',
        () => 'rejected'
      )
  })
  expect(settled).toBe('resolved')
  const text = host.querySelector('[role="alert"]')?.textContent ?? ''
  expect(text).toContain('saved')
  expect(text).toContain('History row is malformed')
  expect(boundary!.pending).toBe(false)
})
