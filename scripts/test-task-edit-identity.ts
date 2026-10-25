/** Real browser/React detail + board, controlled host completion; no server/DB claim. */
import { strict as assert } from 'node:assert'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const root = resolve(import.meta.dir, '..')
const scratch = await mkdtemp(join(tmpdir(), 'goobs-task-identity-'))
const modulePath = (path: string) =>
  JSON.stringify(resolve(root, path).replaceAll('\\', '/'))
const entry = join(scratch, 'entry.tsx')
await writeFile(
  entry,
  [
    `import ${modulePath('src/styles/global.css')}`,
    `import React from ${modulePath('node_modules/react/index.js')}`,
    `import {createRoot} from ${modulePath('node_modules/react-dom/client.js')}`,
    `import {TaskEditIdentityHarness} from ${modulePath('src/components/ProjectBoard/TaskEditIdentityRegression.stories.tsx')}`,
    `createRoot(document.getElementById('root')).render(React.createElement(TaskEditIdentityHarness,{board:location.search.includes('board')}))`,
  ].join('\n')
)
const build = await Bun.build({
  entrypoints: [entry],
  outdir: scratch,
  target: 'browser',
  naming: 'entry.[ext]',
  define: { 'process.env.NODE_ENV': '"development"' },
})
if (!build.success)
  throw new AggregateError(build.logs, 'Task identity browser bundle failed')
const server = Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/entry.js' || path === '/entry.css')
      return new Response(Bun.file(join(scratch, path.slice(1))))
    return new Response(
      '<!doctype html><html><head><link rel="stylesheet" href="/entry.css"></head><body><div id="root"></div><script type="module" src="/entry.js"></script></body></html>',
      { headers: { 'Content-Type': 'text/html' } }
    )
  },
})
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
page.setDefaultTimeout(10_000)
const calls = async (): Promise<unknown[]> =>
  JSON.parse(await page.getByTestId('task-edit-calls').innerText())
const outcomes: {
  surface: string
  name: string
  pass: boolean
  error?: string
}[] = []
const open = async (board: boolean) => {
  await page.goto(server.url.href + (board ? '?board' : ''))
  if (board) {
    await page
      .getByRole('checkbox', {
        name: 'Select task: Identity regression task',
        exact: true,
      })
      .check()
    await page.getByRole('button', { name: 'Manage', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
}
const save = () => page.getByRole('button', { name: 'Save', exact: true })
const cancel = () => page.getByRole('button', { name: 'Cancel', exact: true })
const waitForRefusalPaint = async () => {
  const alert = page
    .getByRole('alert')
    .getByText('Task update refused', { exact: true })
  await alert.waitFor()
  await alert.scrollIntoViewIfNeeded()
  await save().scrollIntoViewIfNeeded()
  await page.waitForFunction(
    () => {
      const alert = document.querySelector('[role="alert"]')
      if (!(alert instanceof HTMLElement)) return false
      const save = document.querySelector('button[data-action="save"]')
      if (!(save instanceof HTMLElement)) return false
      for (const target of [alert, save]) {
        const box = target.getBoundingClientRect()
        if (box.width === 0 || box.height === 0) return false
        for (
          let node: HTMLElement | null = target;
          node;
          node = node.parentElement
        ) {
          const style = getComputedStyle(node)
          if (Number(style.opacity) < 0.99 || style.visibility === 'hidden')
            return false
          const clip = node.getBoundingClientRect()
          if (
            /(hidden|clip|auto|scroll)/.test(style.overflowY) &&
            (box.bottom <= clip.top || box.top >= clip.bottom)
          )
            return false
        }
      }
      return true
    },
    undefined,
    { timeout: 10_000 }
  )
}
try {
  for (const board of [false, true]) {
    const surface = board ? 'board' : 'detail'
    const scenarios: [string, () => Promise<void>][] = [
      [
        'stored IDs, pending refusal and same-ID retry',
        async () => {
          await save().click()
          assert.equal(await save().isDisabled(), true)
          assert.equal(await cancel().isDisabled(), true)
          let recorded = await calls()
          assert.equal(recorded.length, 1)
          assert.equal(typeof recorded[0], 'object')
          assert.deepEqual(JSON.parse(JSON.stringify(recorded[0])), {
            ...(board ? { _id: 'task-identity' } : {}),
            title: 'Identity regression task',
            description: 'The two parents each have a child named Ready.',
            statusId: 'closed',
            substatusId: 'closed-ready',
            schedulingQueueId: '',
            regionId: '',
            teamMember: '',
            nextActionDate: '',
            topicIds: [],
            articleIds: [],
          })
          await page
            .getByRole('button', { name: 'Refresh task catalog', exact: true })
            .click()
          await page
            .getByRole('button', { name: 'Reject task write', exact: true })
            .click()
          await waitForRefusalPaint()
          await page.screenshot({
            path: join(scratch, surface + '-refused.png'),
            fullPage: true,
          })
          assert.equal(await save().isEnabled(), true)
          assert.deepEqual(
            JSON.parse(await page.getByTestId('task-edit-history').innerText()),
            []
          )
          await save().click()
          recorded = await calls()
          assert.equal(recorded.length, 2)
          assert.deepEqual(recorded[1], recorded[0])
          await page
            .getByRole('button', { name: 'Resolve task write', exact: true })
            .click()
          await page
            .getByRole('button', { name: 'Edit', exact: true })
            .waitFor()
          assert.equal(
            await page.getByTestId('stored-task-pair').innerText(),
            'closed/closed-ready'
          )
          assert.equal(await page.getByRole('alert').count(), 0)
        },
      ],
      [
        'Cancel and reopen preserve the stored child',
        async () => {
          await cancel().click()
          await page.getByRole('button', { name: 'Edit', exact: true }).click()
          await save().click()
          const recorded = await calls()
          assert.equal(recorded.length, 1)
          const payload = recorded[0]
          assert(
            payload && typeof payload === 'object' && 'substatusId' in payload
          )
          assert.equal(payload.substatusId, 'closed-ready')
          await page
            .getByRole('button', { name: 'Resolve task write', exact: true })
            .click()
          await page
            .getByRole('button', { name: 'Edit', exact: true })
            .waitFor()
        },
      ],
      [
        'unsaved parent/child selection survives a catalog refresh and refusal',
        async () => {
          await page
            .getByRole('combobox', { name: 'Status', exact: true })
            .click()
          await page.getByRole('option', { name: 'Open', exact: true }).click()
          await page
            .getByRole('combobox', { name: 'Substatus', exact: true })
            .click()
          await page.getByRole('option', { name: 'Ready', exact: true }).click()
          await page
            .getByRole('button', { name: 'Refresh task catalog', exact: true })
            .click()
          await save().click()
          const recorded = await calls()
          const payload = recorded[0]
          assert(
            payload &&
              typeof payload === 'object' &&
              'statusId' in payload &&
              'substatusId' in payload
          )
          assert.equal(payload.statusId, 'open')
          assert.equal(payload.substatusId, 'open-ready')
          assert.deepEqual(
            JSON.parse(await page.getByTestId('task-edit-history').innerText()),
            []
          )
          await page
            .getByRole('button', { name: 'Reject task write', exact: true })
            .click()
          await waitForRefusalPaint()
          assert.deepEqual(
            JSON.parse(await page.getByTestId('task-edit-history').innerText()),
            []
          )
          await save().click()
          assert.deepEqual((await calls())[1], payload)
          await page
            .getByRole('button', { name: 'Resolve task write', exact: true })
            .click()
          await page
            .getByRole('button', { name: 'Edit', exact: true })
            .waitFor()
          assert.equal(
            await page.getByTestId('stored-task-pair').innerText(),
            'open/open-ready'
          )
        },
      ],
    ]
    for (const [name, run] of scenarios) {
      try {
        await open(board)
        await run()
        outcomes.push({ surface, name, pass: true })
      } catch (error) {
        outcomes.push({ surface, name, pass: false, error: String(error) })
      }
    }
    await page.screenshot({
      path: join(scratch, surface + '.png'),
      fullPage: true,
    })
  }
} finally {
  await browser.close()
  await server.stop()
}
const failed = outcomes.filter(row => !row.pass)
const result = {
  scope:
    'real browser and real shared React components; controlled host write, no app server/database',
  scratch,
  cases: outcomes.length,
  passed: outcomes.length - failed.length,
  failed: failed.length,
  outcomes,
}
await writeFile(join(scratch, 'result.json'), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result, null, 2))
process.exitCode = failed.length ? 1 : 0
