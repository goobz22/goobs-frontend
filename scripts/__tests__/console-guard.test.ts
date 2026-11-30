/**
 * The console guard behind every unit test (test-preload.ts): what it records,
 * and that a test which captures its own warning is left alone.
 */
import { expect, test } from 'bun:test'
import { createConsoleGuard } from './console-guard'

/** A console stand-in whose methods record what reached them. */
function fakeConsole() {
  const printed: string[] = []
  const target = {
    error: (...args: unknown[]) => printed.push(`error ${args.join(' ')}`),
    warn: (...args: unknown[]) => printed.push(`warn ${args.join(' ')}`),
    log: (...args: unknown[]) => printed.push(`log ${args.join(' ')}`),
  } as unknown as Console
  return { target, printed }
}

test('an act warning, any console.error and any console.warn are recorded and still printed', () => {
  const { target, printed } = fakeConsole()
  const guard = createConsoleGuard(target)
  target.error(
    'An update to InlineShowTask inside a test was not wrapped in act(...).\n\nWhen testing, ...'
  )
  target.warn('goobs Dialog: opened without an accessible name.')
  target.log('a plain log is not noise')
  expect(guard.take()).toEqual([
    'console.error: An update to InlineShowTask inside a test was not wrapped in act(...).',
    'console.warn: goobs Dialog: opened without an accessible name.',
  ])
  expect(printed).toHaveLength(3)
  // take() drains: the next test starts clean.
  expect(guard.take()).toEqual([])
  guard.uninstall()
})

test('a test that captures its own warning is not reported, and the guard sees the console again after', () => {
  const { target } = fakeConsole()
  const guard = createConsoleGuard(target)
  const guarded = target.warn
  const caught: string[] = []
  target.warn = (...args: unknown[]) => {
    caught.push(args.map(String).join(' '))
  }
  try {
    target.warn('goobs SaveButton: a save ended with no `outcome`')
  } finally {
    target.warn = guarded
  }
  expect(caught).toHaveLength(1)
  expect(guard.take()).toEqual([])
  target.warn('printed after the capture ended')
  expect(guard.take()).toEqual(['console.warn: printed after the capture ended'])
  guard.uninstall()
})

test('uninstall puts the original methods back', () => {
  const { target } = fakeConsole()
  const { error, warn } = target
  const guard = createConsoleGuard(target)
  expect(target.error).not.toBe(error)
  guard.uninstall()
  expect(target.error).toBe(error)
  expect(target.warn).toBe(warn)
})
