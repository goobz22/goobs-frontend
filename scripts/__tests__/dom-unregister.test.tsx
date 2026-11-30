/**
 * A test file's DOM outlives every React render already queued.
 *
 * A render scheduled outside act (a component's own timer firing between two
 * acts: AnimationWrapper ends its 400 ms animation with a state update) runs
 * as a task on React's scheduler, and the task's first line reads
 * `window.event`. When it ran after the file unregistered happy-dom, it threw
 * "window is not defined" between test files and failed the whole suite, only
 * on a host slow enough for the timer to fire inside a test (seen once in
 * `lint:all` during code review round 32 of goobs-frontend#87).
 * `unregisterDom` lets React's scheduler finish what is queued first.
 *
 * Run: bun test ./scripts/__tests__/dom-unregister.test.tsx
 */
import { expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
// This file updates outside act on purpose: that is the case under test.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
const { act, createElement, useState } = await import('react')
const { createRoot } = await import('react-dom/client')

test('a render queued outside act runs before the DOM is unregistered', async () => {
  let setCount: ((value: number) => void) | undefined
  function Probe() {
    const [count, set] = useState(0)
    setCount = set
    return createElement('span', null, String(count))
  }
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => root.render(createElement(Probe)))
  // A timer's update: React queues the render on its scheduler.
  setCount!(1)
  await unregisterDom()
  // Anything still queued would run now, after the unregister, and throw.
  await new Promise(resolve => setImmediate(resolve))
  expect(host.textContent).toBe('1')
})
