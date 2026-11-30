/**
 * Loaded before every test file (bunfig.toml `[test] preload`): a test that
 * prints to console.error or console.warn without capturing it fails, which
 * catches React's "not wrapped in act(...)" warning. See console-guard.ts.
 */
import { afterEach, expect } from 'bun:test'
import { createConsoleGuard } from './console-guard'

const guard = createConsoleGuard(console)

afterEach(() => {
  expect(
    guard.take(),
    'this test printed to console.error or console.warn: wrap state updates in act(...), or capture and assert a warning the test means to produce'
  ).toEqual([])
})
