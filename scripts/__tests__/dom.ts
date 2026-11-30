/**
 * The one way a happy-dom test file unregisters the DOM (`lint:dom-unregister`).
 *
 * A render React queued outside act (a component's own timer firing between
 * two acts: AnimationWrapper ends its 400 ms animation with a state update)
 * runs as a task on React's scheduler, and the task's first line reads
 * `window.event`. happy-dom's unregister deletes the globals at once and then
 * awaits the window's close: a task that ran in that gap threw "window is not
 * defined" between test files and failed the whole suite, only on a host slow
 * enough for the timer to fire inside a test (code review round 32 of
 * goobs-frontend#87). Pinned by dom-unregister.test.tsx.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unstable_IdlePriority, unstable_scheduleCallback } from 'scheduler'

/**
 * Unregister happy-dom's globals once React's scheduler has run every task
 * queued so far. An idle-priority task runs after all of them (the scheduler
 * runs tasks in order of expiry, and idle expires last), so it marks the
 * point where nothing queued before it is left to read the DOM.
 */
export async function unregisterDom(): Promise<void> {
  await new Promise<void>(resolve =>
    unstable_scheduleCallback(unstable_IdlePriority, () => resolve())
  )
  await GlobalRegistrator.unregister()
}
