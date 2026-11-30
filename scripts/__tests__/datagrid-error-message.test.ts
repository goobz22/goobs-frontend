/**
 * DataGrid's error state always says something: an Error with an empty
 * message used to render a bare "Error:" (the refusalMessage class, found by
 * code review round 6 of goobs-frontend#87).
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: DataGrid } = await import('../../src/components/DataGrid')

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

async function renderGrid(error: Error): Promise<string> {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () =>
    root!.render(
      createElement(DataGrid, {
        columns: [{ field: 'name', headerName: 'Name' }],
        rows: [],
        // The grid treats an absent permissions prop as write; say so.
        permissions: { access: 'write' },
        error,
      })
    )
  )
  return host.querySelector('[role="alert"]')?.textContent?.trim() ?? ''
}

test('an error with an empty message still explains itself', async () => {
  const text = await renderGrid(new Error(''))
  expect(text.replace(/^Error:\s*/, '')).not.toBe('')
})

test('an error with a message shows it', async () => {
  expect(await renderGrid(new Error('Rows could not be loaded'))).toContain(
    'Rows could not be loaded'
  )
})
