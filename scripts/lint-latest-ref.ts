/**
 * The latest-ref pattern has one home: src/utils/useLatestRef.ts, which syncs
 * the ref during the commit (a layout effect).
 *
 * The class (code review round 10 of goobs-frontend#87): six components kept
 * a ref to the latest prop with a hand-rolled `useEffect(() => { ref.current =
 * value })`. A passive effect runs after paint, so until then each ref still
 * held the previous render's value: an Escape pressed in that window called
 * the old onClose (Dialog, Panel, Popover), a capture read old handlers
 * (SignatureField), and a write that settled in it was told the form was
 * still on the record it had left (useWriteBoundary). One of the six (IPAM
 * Address) was never read at all.
 *
 * This guard reds, in every src file except the home, printing file:line and
 * always the files-scanned denominator, on an effect (`useEffect`,
 * `useLayoutEffect`, `useInsertionEffect`) whose whole body is assignments to
 * `.current`: use `useLatestRef(value)` instead. An effect that also does other
 * work (attaching a listener, measuring a node) is not this pattern.
 *
 * Usage: bun scripts/lint-latest-ref.ts [--selftest]
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..')
const HOME = 'src/utils/useLatestRef.ts'

/**
 * An effect whose body is only `x.current = ...` lines, with or without a
 * dependency list.
 */
const REF_ONLY_EFFECT =
  /\buse(?:Layout|Insertion)?Effect\(\s*\(\)\s*=>\s*\{\s*\n(?:\s*[\w.]+\.current\s*=[^\n]*\n)+\s*\}\s*(?:,\s*\[[^\]]*\]\s*)?\)/g

export function findHandRolledLatestRefs(source: string): number[] {
  const lineOf = (index: number) => source.slice(0, index).split('\n').length
  return [...source.matchAll(REF_ONLY_EFFECT)].map(match => lineOf(match.index))
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listSourceFiles(path)
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

function selftest(): void {
  const planted = [
    'const onCloseRef = useRef(onClose)\nuseEffect(() => {\n  onCloseRef.current = onClose\n}, [onClose])',
    'useEffect(() => {\n  emitRef.current = { onChange, onBlur }\n  disabledRef.current = disabled\n})',
    'useLayoutEffect(() => {\n  latest.current = value\n}, [value])',
    'useInsertionEffect(() => {\n  handlerRef.current = handler\n})',
    'React.useEffect(() => {\n    valueRef.current = value\n    stateRef.current = state\n  }, [value, state])',
  ]
  for (const source of planted)
    assert.ok(findHandRolledLatestRefs(source).length >= 1, `missed: ${source}`)
  const clean = [
    'const onCloseRef = useLatestRef(onClose)',
    'useEffect(() => {\n  nodeRef.current = element\n  observer.observe(element)\n}, [element])',
    'useEffect(() => {\n  if (!open) return\n  focusRef.current?.focus()\n}, [open])',
    'useLayoutEffect(() => {\n  commentTask.current = taskId\n  commentRevision.current++\n}, [taskId])',
    'const handle = () => {\n  pendingRef.current = true\n}',
  ].join('\n')
  assert.deepEqual(findHandRolledLatestRefs(clean), [])
  console.log(
    `lint-latest-ref selftest: ${planted.length} planted hand-rolled latest refs detected; clean input passes`
  )
}

if (import.meta.main) {
  if (process.argv.includes('--selftest')) {
    selftest()
  } else {
    const files = listSourceFiles(join(ROOT, 'src'))
    let count = 0
    for (const file of files) {
      const path = relative(ROOT, file).replaceAll('\\', '/')
      if (path === HOME) continue
      for (const line of findHandRolledLatestRefs(readFileSync(file, 'utf8'))) {
        console.error(
          `${path}:${line}: hand-rolled latest ref — use useLatestRef(value) from ${HOME}; a passive effect leaves the ref stale until after paint`
        )
        count++
      }
    }
    console.log(
      `lint-latest-ref: ${count} hand-rolled latest refs across ${files.length} src files`
    )
    if (count > 0) process.exit(1)
  }
}
