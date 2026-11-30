/**
 * scripts/scratch.ts: a temporary folder is removed when its scope ends,
 * however it ends, and kept only when asked (code review round 8 of
 * goobs-frontend#87: two browser scripts left a folder behind on every run).
 */
import { expect, test } from 'bun:test'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { scratchDir } from '../scratch'

const base = resolve(import.meta.dir, '../../.runner/scratch-dir-tests')

test('a folder is removed with its contents when its scope ends', () => {
  let path = ''
  {
    using folder = scratchDir('case-', base)
    path = folder.path
    writeFileSync(join(path, 'screenshot.png'), 'png')
    expect(existsSync(path)).toBe(true)
  }
  expect(existsSync(path)).toBe(false)
})

test('a folder is removed when its scope throws', () => {
  let path = ''
  expect(() => {
    using folder = scratchDir('case-', base)
    path = folder.path
    throw new Error('the run failed')
  }).toThrow('the run failed')
  expect(path).not.toBe('')
  expect(existsSync(path)).toBe(false)
})

test('a kept folder stays, and says where it is', () => {
  let path = ''
  const said: string[] = []
  const error = console.error
  console.error = (...parts: unknown[]) => said.push(parts.join(' '))
  try {
    using folder = scratchDir('case-', base)
    path = folder.path
    folder.keep('two cases failed')
  } finally {
    console.error = error
  }
  try {
    expect(existsSync(path)).toBe(true)
    expect(said.join('\n')).toContain(path)
    expect(said.join('\n')).toContain('two cases failed')
  } finally {
    rmSync(path, { recursive: true, force: true })
  }
})

test('a disposable stack that hands off the folder removes it on close', async () => {
  let path = ''
  let close: () => Promise<void> = async () => {}
  {
    await using setup = new AsyncDisposableStack()
    path = setup.use(scratchDir('case-', base)).path
    const owned = setup.move()
    close = () => owned.disposeAsync()
  }
  // Handed off: the scope's end did not remove it ...
  expect(existsSync(path)).toBe(true)
  // ... its new owner does.
  await close()
  expect(existsSync(path)).toBe(false)
})

// Code review round 29 of goobs-frontend#87: the "inside the parent" check was
// `startsWith('..')`, which also refused a folder whose own name starts so.
test('a folder whose own name starts with two dots is removed too', () => {
  let path = ''
  {
    using folder = scratchDir('..case-', base)
    path = folder.path
    expect(existsSync(path)).toBe(true)
  }
  expect(existsSync(path)).toBe(false)
})
