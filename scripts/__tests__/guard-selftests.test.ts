/**
 * Every guard's selftest runs in the gate.
 *
 * A guard's `--selftest` (planted defects caught, clean input passes) is what
 * proves the guard can see anything; one no gate runs proves nothing. Most
 * guards run theirs before every scan, but two did only behind the flag,
 * which no gate passed (`lint:api`, and the story-play runner in
 * `test:browser`): code review round 14 of goobs-frontend#87. So `bun run test`
 * (in `lint:all`, run by CI and prepublishOnly) finds every script with a
 * `--selftest` mode and runs it: a new guard is covered the day it is added.
 */
import { expect, test } from 'bun:test'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(import.meta.dir, '..', '..')
const SCRIPTS = join(ROOT, 'scripts')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (name === '__tests__' || name === 'node_modules') return []
    if (statSync(path).isDirectory()) return walk(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}

/** Scripts that read a `--selftest` argument. */
const guards = walk(SCRIPTS)
  .filter(path => /(['"])--selftest\1/.test(readFileSync(path, 'utf8')))
  .map(path => relative(ROOT, path).replaceAll('\\', '/'))
  .sort()

test('the census finds the guards it must run', () => {
  // A broken census (wrong folder, a changed spelling) would run nothing.
  for (const known of [
    'scripts/lint-api-surface.ts',
    'scripts/lint-no-suppressions.ts',
    'scripts/test-story-plays.ts',
  ])
    expect(guards).toContain(known)
  console.log(`guard selftests: ${guards.length} scripts with a --selftest mode`)
})

// No time cap (timeout 0). A selftest is a whole guard process: its time
// grows with the host's load and with what the guard plants (lint:suppressions
// builds several git repos), and bun's default 5 s cap killed a selftest that
// was passing, under prepublishOnly's load (exit code null at 5014 ms; it
// passes in the same run's own lint:suppressions step). A cap that fails a
// passing run is the defect; the process exits on its own.
for (const guard of guards) {
  test(
    `${guard} --selftest passes`,
    () => {
      const run = Bun.spawnSync(['bun', guard, '--selftest'], {
        cwd: ROOT,
        stdout: 'pipe',
        stderr: 'pipe',
      })
      const output = `${run.stdout.toString()}\n${run.stderr.toString()}`.trim()
      expect(run.exitCode, output).toBe(0)
    },
    { timeout: 0 }
  )
}
