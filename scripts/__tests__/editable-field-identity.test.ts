/**
 * useEditableField's `stored` keeps its identity while the host's value keeps
 * its content: a host that rebuilds an id list on every render (the label
 * fallback does) must not make every memo keyed on it recompute.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { sameIds, useEditableField } =
  await import('../../src/components/ProjectBoard/forms/ShowTask/useEditableField')

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

const seen: (readonly string[])[] = []
function Probe({ ids }: { ids: string[] }) {
  const field = useEditableField(ids, 'record-1', sameIds)
  seen.push(field.stored)
  return null
}

test('a new but equal id list keeps the stored identity', async () => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Probe, { ids: ['a', 'b'] })))
  await act(async () => root!.render(createElement(Probe, { ids: ['a', 'b'] })))
  await act(async () => root!.render(createElement(Probe, { ids: ['b', 'a'] })))
  expect(seen.length).toBeGreaterThanOrEqual(3)
  expect(new Set(seen).size).toBe(1)
  await act(async () => root!.render(createElement(Probe, { ids: ['c'] })))
  expect(seen.at(-1)).toEqual(['c'])
})
