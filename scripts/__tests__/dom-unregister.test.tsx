/**
 * A test file's DOM outlives every React render already queued.
 *
 * A render scheduled outside act (a component's own timer firing between two
 * acts: AnimationWrapper ends its 400 ms animation with a state update) runs
 * as a task on React's scheduler, and the task's first line reads
 * `window.event`. happy-dom's unregister deletes the globals at once and then
 * awaits the window's close: a task that ran in that gap threw "window is not
 * defined" between test files and failed the whole suite, only on a host slow
 * enough for the timer to fire inside a test (seen once in `lint:all` during
 * code review round 32 of goobs-frontend#87). `unregisterDom` lets React's
 * scheduler run what is queued before the globals go.
 *
 * Run: bun test ./scripts/__tests__/dom-unregister.test.tsx
 */
import { expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
const { act, createElement, useState } = await import('react')
const { createRoot } = await import('react-dom/client')

test('a render queued outside act runs before the DOM is unregistered', async () => {
  const rendered: number[] = []
  let setCount: ((value: number) => void) | undefined
  function Probe() {
    const [count, set] = useState(0)
    setCount = set
    rendered.push(count)
    return createElement('span', null, String(count))
  }
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  await act(async () => root.render(createElement(Probe)))
  // A timer's update, outside act on purpose: React queues the render on its
  // scheduler.
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  setCount!(1)
  await unregisterDom()
  expect(rendered).toEqual([0, 1])
})
