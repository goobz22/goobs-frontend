/**
 * The default DataGrid "Export PDF" must capture the grid whose button was
 * clicked. It used to read a module-level singleton that every mounted grid
 * overwrote and every unmount cleared, so with two grids on a page the export
 * captured the LAST-mounted grid, and once any grid unmounted the others'
 * exports failed with "DataGrid container not found for PDF export".
 *
 * html2canvas and jspdf are replaced with recording stand-ins: the oracle is
 * the exact element handed to html2canvas, and no real PDF is written.
 */
import { afterAll, afterEach, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const captured: HTMLElement[] = []
const errors: unknown[][] = []
let finishExport: (() => void) | undefined

mock.module('html2canvas', () => ({
  default: async (element: HTMLElement) => {
    captured.push(element)
    return { width: 40, height: 20, toDataURL: () => 'data:image/png;base64,' }
  },
}))
mock.module('jspdf', () => ({
  default: class {
    addImage(): void {}
    save(): void {
      finishExport?.()
    }
  },
}))

const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: DataGrid } = await import('../../src/components/DataGrid')

type Mounted = { host: HTMLDivElement; root: ReturnType<typeof createRoot> }
const mounted: Mounted[] = []
const originalError = console.error

afterEach(() => {
  for (const grid of mounted.splice(0)) {
    act(() => grid.root.unmount())
    grid.host.remove()
  }
  captured.length = 0
  errors.length = 0
  console.error = originalError
})
afterAll(unregisterDom)

async function mountGrid(label: string): Promise<Mounted> {
  const host = document.createElement('div')
  host.dataset.grid = label
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () =>
    root.render(
      createElement(DataGrid, {
        columns: [{ field: 'name', headerName: 'Name' }],
        rows: [{ id: label, name: label }],
        // The grid treats an absent permissions prop as write; say so.
        permissions: { access: 'write' },
      })
    )
  )
  const grid = { host, root }
  mounted.push(grid)
  return grid
}

/** Click the grid's own Export options cog, then Export PDF; resolve when the export ends. */
async function exportPdf(grid: Mounted): Promise<void> {
  const cog = grid.host.querySelector<HTMLButtonElement>(
    'button[aria-label="Export options"]'
  )
  expect(cog).not.toBeNull()
  await act(async () => cog!.click())
  const item = Array.from(
    document.body.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
  ).find(node => node.textContent?.includes('Export PDF'))
  expect(item).toBeDefined()
  const done = new Promise<void>(resolve => {
    finishExport = resolve
    console.error = (...args: unknown[]) => {
      errors.push(args)
      resolve()
    }
  })
  await act(async () => {
    item!.click()
    await done
  })
}

test('each grid exports its own container when several are mounted', async () => {
  const first = await mountGrid('first')
  const second = await mountGrid('second')

  await exportPdf(first)
  expect(errors).toEqual([])
  expect(captured).toHaveLength(1)
  expect(first.host.contains(captured[0]!)).toBe(true)
  expect(second.host.contains(captured[0]!)).toBe(false)

  await exportPdf(second)
  expect(captured).toHaveLength(2)
  expect(second.host.contains(captured[1]!)).toBe(true)
})

test('a grid still exports after another grid unmounts', async () => {
  const first = await mountGrid('first')
  const second = await mountGrid('second')
  act(() => second.root.unmount())
  second.host.remove()
  mounted.splice(mounted.indexOf(second), 1)

  await exportPdf(first)
  expect(errors).toEqual([])
  expect(captured).toHaveLength(1)
  expect(first.host.contains(captured[0]!)).toBe(true)
})
