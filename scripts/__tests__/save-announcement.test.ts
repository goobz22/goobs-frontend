import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
import { readFileSync } from 'node:fs'
import { inspectSaveAnnouncement, selftest } from '../lint-save-announcement'

GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: SaveButton } =
  await import('../../src/components/Button/SaveButton')
let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

test('the announcement oracle rejects planted defects and accepts the clean transition', () => {
  expect(selftest).not.toThrow()
})

test('the actual shared SaveButton never treats unknown as success', () => {
  const source = readFileSync(
    new URL('../../src/components/Button/SaveButton.tsx', import.meta.url),
    'utf8'
  )
  expect(inspectSaveAnnouncement(source)).toEqual([])
})

for (const scenario of [
  {
    name: 'unreported outcome',
    outcome: undefined,
    expected: 'Save attempt finished',
  },
  {
    name: 'confirmed success',
    outcome: 'success' as const,
    expected: 'Save complete',
  },
  { name: 'reported failure', outcome: 'error' as const, expected: '' },
  {
    name: 'custom failure',
    outcome: 'error' as const,
    failedLabel: 'Save failed',
    expected: 'Save failed',
  },
  {
    name: 'custom unknown',
    outcome: undefined,
    unknownLabel: 'Attempt ended',
    expected: 'Attempt ended',
  },
  {
    name: 'suppressed unknown',
    outcome: undefined,
    unknownLabel: '',
    expected: '',
  },
  {
    // A caller that silenced the completion cue (it announces its own
    // success) stays silent when it reports no outcome.
    name: 'completion cue suppressed by the caller',
    outcome: undefined,
    completedLabel: '',
    expected: '',
  },
  {
    // A caller with its own completion words (translated, or its own
    // wording) never hears the library's English, and never hears its
    // success words for an unreported outcome: it hears nothing (code
    // review round 25 of goobs-frontend#87).
    name: 'custom completion words, unreported outcome',
    outcome: undefined,
    completedLabel: 'Gespeichert',
    expected: '',
  },
  {
    name: 'custom completion words, confirmed success',
    outcome: 'success' as const,
    completedLabel: 'Gespeichert',
    expected: 'Gespeichert',
  },
]) {
  test(`real SaveButton pending lifecycle: ${scenario.name}`, () => {
    // Beside custom completion words, each close with no outcome is silent
    // and warns in development (round 34); captured here, counted below.
    const warnings: string[] = []
    const original = console.warn
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(' '))
    }
    try {
      lifecycle()
    } finally {
      console.warn = original
    }
    const custom =
      scenario.unknownLabel === undefined &&
      scenario.completedLabel !== undefined &&
      scenario.completedLabel !== '' &&
      scenario.completedLabel !== 'Save complete'
    // Two closes: the first carries the scenario's outcome, the retry none.
    const silentCloses = custom ? (scenario.outcome === undefined ? 2 : 1) : 0
    expect(
      warnings.filter(text => text.includes('goobs SaveButton'))
    ).toHaveLength(silentCloses)
    expect(warnings.filter(text => !text.includes('goobs SaveButton'))).toEqual([])
  })
  function lifecycle() {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    const render = (pending: boolean, finished = false) =>
      act(() => {
        root!.render(
          createElement(SaveButton, {
            valid: true,
            pending,
            outcome: finished ? scenario.outcome : undefined,
            ...(scenario.failedLabel === undefined
              ? {}
              : { failedLabel: scenario.failedLabel }),
            ...(scenario.completedLabel === undefined
              ? {}
              : { completedLabel: scenario.completedLabel }),
            ...(scenario.unknownLabel === undefined
              ? {}
              : { unknownLabel: scenario.unknownLabel }),
          })
        )
      })
    render(false)
    expect(host.querySelector('[role="status"]')?.textContent).toBe('')
    render(true)
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Saving…')
    expect(host.querySelector('button')?.disabled).toBe(true)
    render(false, true)
    expect(host.querySelector('[role="status"]')?.textContent).toBe(
      scenario.expected
    )
    expect(host.querySelector('button')?.disabled).toBe(false)
    expect(host.querySelector('button')?.type).toBe('submit')
    // Retry in the same mounted control cannot inherit a previous success.
    render(true)
    render(false)
    expect(host.querySelector('[role="status"]')?.textContent).toBe(
      scenario.unknownLabel ??
        (scenario.completedLabel === undefined ||
        scenario.completedLabel === 'Save complete'
          ? 'Save attempt finished'
          : '')
    )
  }
}

// Code review round 34 of goobs-frontend#87: beside a caller's own completion
// words, an unreported outcome is silent (the library never speaks English
// over them, nor claims a success it was not told of). A caller that never
// passes `outcome` was muted without a sign. In development, the silent close
// warns, naming the fix; a reported outcome, an `unknownLabel`, or the default
// words never warn.
for (const [name, extra, warns] of [
  ['custom words, no outcome', { completedLabel: 'Gespeichert' }, true],
  ['custom words, an outcome', { completedLabel: 'Gespeichert', outcome: 'success' }, false],
  ['custom words, an unknownLabel', { completedLabel: 'Gespeichert', unknownLabel: 'Fertig' }, false],
  ['custom words cleared on purpose', { completedLabel: '' }, false],
  ['the default words', {}, false],
] as const) {
  test(`a silent close warns in development: ${name}`, () => {
    const warnings: string[] = []
    const original = console.warn
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(' '))
    }
    try {
      host = document.createElement('div')
      document.body.appendChild(host)
      root = createRoot(host)
      const render = (pending: boolean) =>
        act(() => {
          root!.render(
            createElement(SaveButton, {
              valid: true,
              pending,
              outcome: undefined,
              ...extra,
            })
          )
        })
      render(false)
      render(true)
      render(false)
    } finally {
      console.warn = original
    }
    const ours = warnings.filter(text => text.includes('goobs SaveButton'))
    expect(ours.length).toBe(warns ? 1 : 0)
    if (warns) expect(ours[0]).toContain('outcome')
  })
}
