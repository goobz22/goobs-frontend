/** Isolated real-browser fixtures shared by component regression scripts. */
import { writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium, type Browser, type BrowserContext } from 'playwright'
import { scratchDir } from './scratch'

const root = resolve(import.meta.dir, '..')
export const fixtureImport = (path: string) =>
  JSON.stringify(resolve(root, path).replaceAll('\\', '/'))

export interface BrowserFixtureOptions {
  /** The page's viewport; Playwright's default (1280x720) when omitted. */
  viewport?: { width: number; height: number }
}

/**
 * Bundle `source` (after the library's global styles) into a fresh scratch
 * folder, serve it on a free local port, and open it in a real browser
 * (`GOOBS_CDP_URL` attaches to a running one instead). `close()` closes the
 * page, browser and server, then removes the folder unless `keep(reason)` was
 * called (a failed run's screenshots). A fixture that fails to start cleans up
 * after itself.
 */
export async function browserFixture(
  source: string,
  options: BrowserFixtureOptions = {}
) {
  await using setup = new AsyncDisposableStack()
  const scratch = setup.use(scratchDir('goobs-browser-fixture-'))
  let browser: Browser | undefined
  let context: BrowserContext | undefined
  let server: ReturnType<typeof Bun.serve> | undefined
  // Disposed before the folder (last in, first out): nothing still reads it
  // when it is removed.
  setup.defer(async () => {
    await context?.close()
    await browser?.close()
    await server?.stop(true)
  })
  const entry = join(scratch.path, 'entry.tsx')
  await writeFile(
    entry,
    `import ${fixtureImport('src/styles/global.css')}\n${source}`
  )
  const build = await Bun.build({
    entrypoints: [entry],
    outdir: scratch.path,
    target: 'browser',
    naming: 'entry.[ext]',
    define: { 'process.env.NODE_ENV': '"development"' },
  })
  if (!build.success)
    throw new AggregateError(build.logs, 'fixture build failed')
  server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname
      if (path === '/entry.js' || path === '/entry.css')
        return new Response(Bun.file(join(scratch.path, path.slice(1))))
      return new Response(
        '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/entry.css"></head><body><div id="root"></div><script type="module" src="/entry.js"></script></body></html>',
        { headers: { 'Content-Type': 'text/html' } }
      )
    },
  })
  browser = process.env.GOOBS_CDP_URL
    ? await chromium.connectOverCDP(process.env.GOOBS_CDP_URL)
    : await chromium.launch({ headless: true })
  context = await browser.newContext(
    options.viewport ? { viewport: options.viewport } : {}
  )
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  // Started: the caller owns the cleanup now.
  const owned = setup.move()
  return {
    page,
    errors,
    url: `http://127.0.0.1:${server.port}`,
    /** The fixture's folder, for screenshots and results. */
    scratch: scratch.path,
    keep: scratch.keep,
    close: () => owned.disposeAsync(),
  }
}
