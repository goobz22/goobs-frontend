/**
 * One click on a number field's step button reports one change.
 *
 * InternalIncrement called onChange inside a setState updater (code review
 * round 30 of goobs-frontend#87, pre-existing). React may run an updater more
 * than once (it does in StrictMode, and when it re-renders), so a parent got
 * the change twice.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { StrictMode, act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: InternalIncrement } = await import(
  '../../src/components/Field/Number/InternalIncrement'
)

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

for (const [name, label, start, expected] of [
  ['increase', 'Increase value', '4', 5],
  ['decrease', 'Decrease value', '4', 3],
] as const) {
  test(`one ${name} click reports one change, in StrictMode too`, async () => {
    const changes: number[] = []
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    await act(async () =>
      root!.render(
        createElement(
          StrictMode,
          null,
          createElement(InternalIncrement, {
            label: 'Seats',
            initialValue: start,
            onChange: (value: number) => {
              changes.push(value)
            },
          })
        )
      )
    )
    const button = host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
    if (!button) throw new Error('no ' + label + ' button')
    // A keyboard activation (detail 0): the step runs on click.
    await act(async () => button.click())
    expect(changes).toEqual([expected])
    expect(host.querySelector('input')?.value).toBe(String(expected))
  })
}

// Two steps before React renders (two quick key presses, a press-and-hold
// tick) count two: each starts from the one before it.
test('two steps in one batch count two', async () => {
  const changes: number[] = []
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () =>
    root!.render(
      createElement(InternalIncrement, {
        label: 'Seats',
        initialValue: '4',
        onChange: (value: number) => {
          changes.push(value)
        },
      })
    )
  )
  const up = host.querySelector<HTMLButtonElement>('button[aria-label="Increase value"]')
  await act(async () => {
    up!.click()
    up!.click()
  })
  expect(changes).toEqual([5, 6])
  expect(host.querySelector('input')?.value).toBe('6')
  // A value typed after the steps is where the next step starts, even when
  // it is the value those steps started from.
  const input = host.querySelector('input')!
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    setter.call(input, '4')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => up!.click())
  expect(changes.at(-1)).toBe(5)
  expect(input.value).toBe('5')
})
