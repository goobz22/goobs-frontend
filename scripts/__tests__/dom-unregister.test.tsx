/**
 * A test file's DOM outlives every task already queued on React's scheduler.
 *
 * React runs a render queued outside act (a component's own timer firing
 * between two acts: AnimationWrapper ends its 400 ms animation with a state
 * update) as a task on its scheduler, and the task's first line reads
 * `window.event`. happy-dom's unregister deletes the globals at once and then
 * awaits the window's close: a task that ran in that gap threw "window is not
 * defined" between test files and failed the whole suite, only on a host slow
 * enough for the timer to fire inside a test (seen once in `lint:all` during
 * code review round 32 of goobs-frontend#87). `unregisterDom` lets the
 * scheduler run what is queued before the globals go.
 *
 * The test queues such a task itself. A React render would only stand in for
 * one in the first test file that loads react-dom: react-dom keeps the
 * `queueMicrotask` of the happy-dom window it loaded under, which is closed by
 * the time a later file runs.
 *
 * Run: bun test ./scripts/__tests__/dom-unregister.test.tsx
 */
import { expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unstable_NormalPriority, unstable_scheduleCallback } from 'scheduler'
import { unregisterDom } from './dom'
GlobalRegistrator.register()

test('a task queued on React’s scheduler runs while the DOM still exists', async () => {
  const seen: string[] = []
  // What a queued render does first: read the window.
  unstable_scheduleCallback(unstable_NormalPriority, () => {
    seen.push(typeof (globalThis as { window?: unknown }).window)
  })
  await unregisterDom()
  expect(seen).toEqual(['object'])
})
