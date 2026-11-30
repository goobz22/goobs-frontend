/**
 * Every unit test runs with a quiet console: a `console.error` or
 * `console.warn` a test did not ask for fails that test.
 *
 * React reports a state update outside `act(...)` only as a console error
 * ("An update to InlineShowTask inside a test was not wrapped in act(...)"),
 * so 34 of them scrolled past a green suite: the assertion after such an
 * update can read the screen before the update lands. Library dev warnings
 * (SaveButton's silent close, Dialog's missing name) printed the same way
 * from tests that never meant to trigger them. Now any of these fails the
 * test that printed it, named in the failure.
 *
 * A test that means to produce a warning replaces `console.warn` or
 * `console.error` itself for its own span and asserts on what it caught (see
 * save-announcement.test.ts); while replaced, the guard does not see those
 * calls, and it sees the console again once the test puts it back.
 *
 * test-preload.ts installs it for every `bun test` (bunfig.toml's
 * `[test] preload`); createConsoleGuard is pinned by console-guard.test.ts.
 */
type ConsoleMethod = 'error' | 'warn'

export interface ConsoleGuard {
  /** Every unexpected call since the last take, as `console.<method>: <first line>`. */
  take(): string[]
  /** Put the original console methods back. */
  uninstall(): void
}

/**
 * Wrap `target.error` and `target.warn` so each call is recorded (and still
 * printed, so its full text shows beside the failure).
 *
 * @param target - The console to guard; `console` in the preload.
 * @returns The recorder: take() drains what was recorded.
 */
export function createConsoleGuard(target: Console): ConsoleGuard {
  const recorded: string[] = []
  const originals = { error: target.error, warn: target.warn }
  for (const method of ['error', 'warn'] as const) {
    const original: (...args: unknown[]) => void = originals[method]
    const guarded = (...args: unknown[]) => {
      const firstLine = args.map(String).join(' ').split('\n')[0] ?? ''
      recorded.push(`console.${method}: ${firstLine}`)
      original.apply(target, args)
    }
    target[method as ConsoleMethod] = guarded
  }
  return {
    take: () => recorded.splice(0),
    uninstall: () => {
      target.error = originals.error
      target.warn = originals.warn
    },
  }
}

