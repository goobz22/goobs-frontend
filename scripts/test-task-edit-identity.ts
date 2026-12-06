/** Real browser/React detail + board, controlled host completion; no server/DB claim. */
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { browserFixture, fixtureImport } from './browser-fixture'

const fixture = await browserFixture(
  [
    `import React from ${fixtureImport('node_modules/react/index.js')}`,
    `import {createRoot} from ${fixtureImport('node_modules/react-dom/client.js')}`,
    `import {TaskEditIdentityHarness} from ${fixtureImport('src/components/ProjectBoard/TaskEditIdentityRegression.stories.tsx')}`,
    `createRoot(document.getElementById('root')).render(React.createElement(TaskEditIdentityHarness,{board:location.search.includes('board')}))`,
  ].join('\n'),
  { viewport: { width: 1280, height: 1000 } }
)
const { page } = fixture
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
  await page.goto(fixture.url + (board ? '/?board' : '/'))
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
let finished = false
try {
  for (const board of [false, true]) {
    const surface = board ? 'board' : 'detail'
    const scenarios: [string, () => Promise<void>][] = [
      [
        'changing the parent leaves its child for the host to select',
        async () => {
          await page.getByRole('combobox', { name: 'Status', exact: true }).click()
          await page.getByRole('option', { name: 'Open', exact: true }).click()
          await save().click()
          assert.deepEqual(await calls(), [
            { ...(board ? { _id: 'task-identity' } : {}), statusId: 'open' },
          ])
          await page.getByRole('button', { name: 'Resolve task write', exact: true }).click()
          await page.getByRole('button', { name: 'Edit', exact: true }).waitFor()
          assert.equal(await page.getByTestId('stored-task-pair').innerText(), 'open/open-ready')
          await page.getByRole('button', { name: 'Edit', exact: true }).click()
          await page.getByRole('combobox', { name: 'Substatus', exact: true }).click()
          assert.equal(
            await page.locator('[role="option"][aria-selected="true"]').getAttribute('data-option-id'),
            'open-ready'
          )
        },
      ],
      [
        'choosing the blank child sends an explicit empty value',
        async () => {
          await page.getByRole('combobox', { name: 'Status', exact: true }).click()
          await page.getByRole('option', { name: 'Open', exact: true }).click()
          const substatus = page.getByRole('combobox', { name: 'Substatus', exact: true })
          await substatus.click()
          await page.getByRole('option', { name: 'Ready', exact: true }).click()
          await substatus.click()
          await page.locator('[role="option"][data-option-id=""]').click()
          await save().click()
          assert.deepEqual(await calls(), [
            { ...(board ? { _id: 'task-identity' } : {}), statusId: 'open', substatusId: '' },
          ])
          await page.getByRole('button', { name: 'Reject task write', exact: true }).click()
          await waitForRefusalPaint()
          assert.equal(await page.getByTestId('stored-task-pair').innerText(), 'closed/closed-ready')
        },
      ],
      [
        'stored IDs, pending refusal and same-ID retry',
        async () => {
          // A Save writes the fields the user changed (round 12 of #87): the
          // user picks another sub-status of the stored parent (re-picking the
          // stored one is no change, round 16), so the write carries the
          // stored parent with the new child.
          await page
            .getByRole('combobox', { name: 'Substatus', exact: true })
            .click()
          await page
            .getByRole('option', { name: 'Escalated', exact: true })
            .click()
          await save().click()
          assert.equal(await save().isDisabled(), true)
          assert.equal(await cancel().isDisabled(), true)
          let recorded = await calls()
          assert.equal(recorded.length, 1)
          assert.equal(typeof recorded[0], 'object')
          assert.deepEqual(JSON.parse(JSON.stringify(recorded[0])), {
            ...(board ? { _id: 'task-identity' } : {}),
            statusId: 'closed',
            substatusId: 'closed-escalated',
          })
          await page
            .getByRole('button', { name: 'Refresh task catalog', exact: true })
            .click()
          await page
            .getByRole('button', { name: 'Reject task write', exact: true })
            .click()
          await waitForRefusalPaint()
          await page.screenshot({
            path: join(fixture.scratch, surface + '-refused.png'),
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
            'closed/closed-escalated'
          )
          assert.equal(await page.getByRole('alert').count(), 0)
        },
      ],
      [
        'Cancel and reopen preserve the stored child',
        async () => {
          await cancel().click()
          await page.getByRole('button', { name: 'Edit', exact: true }).click()
          // The reopened editor holds the stored child, not the first 'Ready'.
          const substatus = page.getByRole('combobox', {
            name: 'Substatus',
            exact: true,
          })
          await substatus.click()
          assert.equal(
            await page
              .locator('[role="option"][aria-selected="true"]')
              .getAttribute('data-option-id'),
            'closed-ready'
          )
          await substatus.click()
          await save().click()
          // Untouched, nothing is written (round 13 of #87): the editor just
          // closes and the host keeps the stored pair.
          await page
            .getByRole('button', { name: 'Edit', exact: true })
            .waitFor()
          assert.deepEqual(await calls(), [])
          assert.equal(
            await page.getByTestId('stored-task-pair').innerText(),
            'closed/closed-ready'
          )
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
      path: join(fixture.scratch, surface + '.png'),
      fullPage: true,
    })
  }
  finished = true
} finally {
  // A failed or interrupted run keeps its folder (the screenshots and
  // result.json) and says where; a passing run leaves nothing behind.
  if (!finished || outcomes.some(row => !row.pass)) {
    await writeFile(
      join(fixture.scratch, 'result.json'),
      JSON.stringify(outcomes, null, 2)
    )
    fixture.keep('task identity cases failed: screenshots and result.json')
  }
  await fixture.close()
}
const failed = outcomes.filter(row => !row.pass)
const result = {
  scope:
    'real browser and real shared React components; controlled host write, no app server/database',
  cases: outcomes.length,
  passed: outcomes.length - failed.length,
  failed: failed.length,
  outcomes,
}
console.log(JSON.stringify(result, null, 2))
process.exitCode = failed.length ? 1 : 0
