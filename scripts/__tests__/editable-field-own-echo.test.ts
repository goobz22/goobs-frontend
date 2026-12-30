/**
 * A host value that is this form's own earlier write coming back is the host
 * catching up, not a newer value (code review round 11 of goobs-frontend#87).
 *
 * The user saves queue A, then queue B. While B is pending, the host's
 * refresh after A lands. useEditableField took any host change as newer than
 * a pending write, so B's commit was dropped: the form showed A although B
 * was saved, and the next unrelated Save wrote A back over B. A value that is
 * not one of this form's writes (someone else's edit) still wins.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement, useLayoutEffect } = await import('react')
const { createRoot } = await import('react-dom/client')
const { useEditableField } =
  await import('../../src/components/ProjectBoard/forms/ShowTask/useEditableField')
type Field = ReturnType<typeof useEditableField<string>>

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
let field: Field | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
  field = undefined
})
afterAll(unregisterDom)

function Probe({ stored, record }: { stored: string; record: string }) {
  const current = useEditableField(stored, record)
  // Handed out after each commit, never during render.
  useLayoutEffect(() => {
    field = current
  })
  return null
}
/** Render with the host's value for the field (of `record`). */
async function hostHas(stored: string, record = 'task-1') {
  if (!host) {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  }
  await act(async () => root!.render(createElement(Probe, { stored, record })))
}
/** A write of `value` that started at `since` succeeded. */
async function committed(value: string, since: Field['writeStart']) {
  await act(async () => field!.commit(value, { since }))
}

test("the host catching up on the form's first save does not undo its second", async () => {
  await hostHas('queue-x')
  const startA = field!.writeStart
  await committed('queue-a', startA)
  const startB = field!.writeStart
  // B is pending when the host's refresh after A lands.
  await hostHas('queue-a')
  expect(field!.stored).toBe('queue-a')
  await committed('queue-b', startB)
  expect(field!.stored).toBe('queue-b')
  expect(field!.ownWrite).toBe(true)
  // Then the host catches up on B.
  await hostHas('queue-b')
  expect(field!.stored).toBe('queue-b')
  expect(field!.ownWrite).toBe(false)
})

test("an older own write coming back never hides the form's newer one", async () => {
  await hostHas('queue-x')
  await committed('queue-a', field!.writeStart)
  await committed('queue-b', field!.writeStart)
  await hostHas('queue-a')
  expect(field!.stored).toBe('queue-b')
  expect(field!.ownWrite).toBe(true)
})

test("someone else's value that lands while a write is pending still wins", async () => {
  await hostHas('queue-x')
  await committed('queue-a', field!.writeStart)
  const startB = field!.writeStart
  // Another user moves the task to queue Y while B is pending.
  await hostHas('queue-y')
  await committed('queue-b', startB)
  expect(field!.stored).toBe('queue-y')
  expect(field!.ownWrite).toBe(false)
})

test('a value that is not one of the form’s writes ends the catch-up: a later echo is newer', async () => {
  await hostHas('queue-x')
  await committed('queue-a', field!.writeStart)
  const startB = field!.writeStart
  // Someone else's edit lands, then the host shows A again (their edit was
  // reverted, or A was set again elsewhere): neither is this form's catch-up.
  await hostHas('queue-y')
  await hostHas('queue-a')
  await committed('queue-b', startB)
  expect(field!.stored).toBe('queue-a')
})

// Code review round 13 of goobs-frontend#87: a write of the value the host
// already shows leaves nothing for the host to catch up on, so it is not an
// own write (it stayed one forever, and every later Save re-sent it over
// changes made elsewhere).
test('a write of the value the host already shows is not an own write', async () => {
  await hostHas('region-1')
  await committed('region-1', field!.writeStart)
  expect(field!.ownWrite).toBe(false)
  expect(field!.stored).toBe('region-1')
})

test('a write back to the host value after an own write ends the own write', async () => {
  await hostHas('region-1')
  await committed('region-2', field!.writeStart)
  expect(field!.ownWrite).toBe(true)
  // The user picks the original back, and saves: the host shows it already.
  await committed('region-1', field!.writeStart)
  expect(field!.ownWrite).toBe(false)
  expect(field!.stored).toBe('region-1')
  // Someone else's later value is followed, not overwritten as an own write.
  await hostHas('region-3')
  expect(field!.stored).toBe('region-3')
})

// Code review round 15 of goobs-frontend#87: a visit to a record starts its
// count of foreign values at 0 again, so a write that started on an earlier
// visit passed the check and overwrote a change made elsewhere meanwhile.
test('a write that started on an earlier visit to the record never lands on a later one', async () => {
  await hostHas('status-open', 'task-a')
  const start = field!.writeStart
  // The host shows another task and comes back; meanwhile someone else
  // changed this one.
  await hostHas('status-other', 'task-b')
  await hostHas('status-y', 'task-a')
  await committed('status-x', start)
  expect(field!.stored).toBe('status-y')
  expect(field!.ownWrite).toBe(false)
})

// Code review round 17 of goobs-frontend#87: a write back to the host's value
// while an earlier write is still waiting for the host forgot that earlier
// write, so its late echo was taken for someone else's change: an unlinked
// article came back as linked (and the next link wrote it back).
test("an earlier write's late echo after a write back to the host's value is catch-up", async () => {
  await hostHas('unlinked')
  await committed('linked', field!.writeStart)
  // The user undoes it before the host shows the first write.
  await committed('unlinked', field!.writeStart)
  expect(field!.stored).toBe('unlinked')
  // The host shows nothing newer than itself: nothing of this form's is
  // re-sent as its own write.
  expect(field!.ownWrite).toBe(false)
  // The first write's echo arrives late: catch-up, the second write stands.
  await hostHas('linked')
  expect(field!.stored).toBe('unlinked')
  expect(field!.ownWrite).toBe(true)
  // The second write's echo: the host has caught up on everything.
  await hostHas('unlinked')
  expect(field!.stored).toBe('unlinked')
  expect(field!.ownWrite).toBe(false)
})

test('a draft remembers what it was typed over, whatever a refresh brings', async () => {
  const typed = (value: string) => act(async () => field!.set(value))
  await hostHas('A')
  await typed('A and mine')
  await hostHas('B')
  await typed('A and mine too')
  expect(field!.stored).toBe('B')
  expect(field!.replaces).toBe('A')
  // Typing that passes through the newer words is still over the old ones.
  await typed('B')
  await typed('B and mine')
  expect(field!.replaces).toBe('A')
  // Put back to them, it is no change, though the newer words are stored.
  await typed('A')
  expect(field!.dirty).toBe(false)
  await act(async () => field!.reset())
  expect(field!.value).toBe('B')
  await typed('B and mine')
  expect(field!.replaces).toBe('B')
  // The host shows the draft's own words: the save landed, its answer did not.
  await hostHas('B and mine')
  await typed('B and mine, and more')
  expect(field!.replaces).toBe('B and mine')
  await act(async () => field!.reset())
  expect(field!.replaces).toBe('B and mine')
})
