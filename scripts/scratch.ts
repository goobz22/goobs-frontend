/**
 * Temporary folders for scripts and tests: the one home (`lint:scratch-dirs`
 * refuses `mkdtemp` anywhere else), so none is left behind.
 *
 * Declare one with `using` (or hand it to a `DisposableStack` with `.use()`):
 * it is removed when that scope ends, however it ends. `keep(reason)` keeps it
 * instead and prints where it is, for a failed run whose screenshots or
 * results someone will want to read.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

export interface ScratchDir extends Disposable {
  readonly path: string
  /** Keep the folder when its scope ends, and say where it is and why. */
  keep: (reason: string) => void
}

export function scratchDir(
  prefix: string,
  parent: string = tmpdir()
): ScratchDir {
  mkdirSync(parent, { recursive: true })
  const path = mkdtempSync(join(parent, prefix))
  let keptFor: string | undefined
  return {
    path,
    keep: reason => {
      keptFor = reason
    },
    [Symbol.dispose]: () => {
      if (keptFor !== undefined) {
        console.error(`Kept ${path} (${keptFor})`)
        return
      }
      // Only this folder, and only inside the parent it was made in. A name
      // that merely starts with ".." is inside it.
      const child = relative(resolve(parent), resolve(path))
      const outside =
        child === '..' || child.startsWith(`..${sep}`) || isAbsolute(child)
      if (!child || outside)
        throw new Error(`Refusing to remove ${path}: not inside ${parent}`)
      rmSync(path, { recursive: true, force: true })
    },
  }
}
