/**
 * Real-browser layout and input checks for the faults ThothOS worked around in
 * its own stylesheets (ThothOS #1618, #1706, #1722, #4202, #5101): nothing is
 * drawn past a phone's edge, and touch and typing do what they look like.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type Axe from 'axe-core'
import { browserFixture, fixtureImport } from './browser-fixture'

const AXE_SOURCE = readFileSync(
  new URL('../node_modules/axe-core/axe.min.js', import.meta.url),
  'utf8'
)
const PHONE = { width: 390, height: 844 }
const DESK = { width: 1280, height: 900 }
const fixture = await browserFixture(
  `import { drawPhoneSurface } from ${fixtureImport('scripts/fixtures/phone-layout.tsx')}; drawPhoneSurface()`,
  { viewport: PHONE }
)
const { page, errors } = fixture
page.setDefaultTimeout(10_000)

const show = async (surface: string, viewport = PHONE) => {
  await page.setViewportSize(viewport)
  await page.goto(`${fixture.url}/?show=${surface}`)
  await page.locator('#root > *').first().waitFor()
}
/** The visible elements inside `selector` that end past the right edge. */
const pastTheEdge = (selector: string) =>
  page.evaluate(
    css =>
      [...document.querySelectorAll<HTMLElement>(css)]
        .filter(node => {
          const box = node.getBoundingClientRect()
          return box.width > 0 && box.right > window.innerWidth + 0.5
        })
        .map(
          node =>
            `${node.outerHTML.slice(0, 80)} ends at ${node.getBoundingClientRect().right}`
        ),
    selector
  )
/** What axe reports for a row or grid with a child of a role it can't own. */
const wrongChildren = async () => {
  await page.evaluate(AXE_SOURCE)
  return page.evaluate(async () => {
    const { axe } = window as unknown as { axe: typeof Axe }
    const { violations, passes } = await axe.run(document.body, {
      runOnly: ['aria-required-children'],
    })
    if (passes.length + violations.length === 0)
      return ['axe checked no element']
    return violations.flatMap(({ nodes }) =>
      nodes.map(({ html, failureSummary }) => `${failureSummary} ${html}`)
    )
  })
}
const boxOf = async (selector: string) => {
  const box = await page.locator(selector).first().boundingBox()
  assert.ok(box, `${selector} is drawn`)
  return box
}

const cases: [string, () => Promise<void>][] = [
  [
    'the new task form stacks on a phone, every control within its width',
    async () => {
      await show('new-task')
      assert.deepEqual(await pastTheEdge('input, textarea, button'), [])
      const list = await boxOf('ul')
      const title = await boxOf('input')
      assert.ok(title.y > list.y + list.height, 'the form is under the list')
      assert.ok(title.width > 250, `the title field is ${title.width}px wide`)
      await page.locator('[data-action="create"]').click()
      assert.equal(
        await page
          .locator(':is(input, textarea, button)[aria-invalid="true"]')
          .count(),
        4
      )
      assert.equal(
        await page.evaluate(() => document.activeElement?.tagName),
        'INPUT'
      )
    },
  ],
  [
    'the new task form keeps its two columns on a desktop',
    async () => {
      await show('new-task', DESK)
      const list = await boxOf('ul')
      const title = await boxOf('input')
      assert.ok(title.x > list.x + 200, 'the form is beside the list')
    },
  ],
  [
    'card actions and a long accordion title stay within a phone',
    async () => {
      await show('cards')
      assert.deepEqual(await pastTheEdge('button, h1, h2, h3, h4, li'), [])
      await show('accordion')
      assert.deepEqual(await pastTheEdge('button'), [])
    },
  ],
  [
    'a card title keeps its room in a narrow card on a wide screen',
    async () => {
      await show('narrow-card', DESK)
      const title = await boxOf('[data-card-title="true"]')
      assert.ok(title.width >= 90, `the title has ${title.width}px`)
      const card = await boxOf('[data-card="true"]')
      const last = page.locator('[data-card-header-actions] button').last()
      const button = await last.boundingBox()
      assert.ok(button)
      assert.ok(button.x + button.width <= card.x + card.width)
    },
  ],
  [
    'the editor mode labels have room between them',
    async () => {
      await show('editor')
      const group = page.getByRole('group', { name: 'Editor mode' })
      await group.waitFor()
      const paddings = await group
        .locator('button')
        .evaluateAll(buttons =>
          buttons.map(button =>
            Number.parseFloat(getComputedStyle(button).paddingLeft)
          )
        )
      assert.equal(paddings.length, 3)
      for (const padding of paddings)
        assert.ok(padding >= 10, `a mode label has ${padding}px of padding`)
      assert.deepEqual(await pastTheEdge('button'), [])
    },
  ],
  [
    'a menu that opens upward stays inside the screen, border included',
    async () => {
      for (const label of ['Low picker', 'Low chips']) {
        await show('menus')
        await page.getByRole('combobox', { name: label }).first().click()
        const menu = page.locator('[data-popover]').first()
        await menu.waitFor()
        const box = await menu.boundingBox()
        assert.ok(box)
        assert.ok(box.y >= 7, `${label}: the menu starts at ${box.y}`)
        assert.ok(box.y + box.height <= PHONE.height, `${label}: it ends below`)
        assert.equal(
          await menu.evaluate(node => getComputedStyle(node).boxSizing),
          'border-box'
        )
      }
    },
  ],
  [
    'every button of a seven-column phone card sits in a gridcell',
    async () => {
      await show('grid')
      const card = page.locator('[data-card="true"]').first()
      await card.waitFor()
      const expand = card.locator('button[data-action="toggle"]')
      assert.equal(await expand.count(), 1)
      assert.equal(
        await card
          .locator('button')
          .evaluateAll(
            buttons =>
              buttons.filter(button => !button.closest('[role="gridcell"]'))
                .length
          ),
        0
      )
      assert.deepEqual(await wrongChildren(), [])
      await expand.click()
      await card.getByText('a f6', { exact: true }).waitFor()
      assert.deepEqual(await wrongChildren(), [])
    },
  ],
  [
    'the first selection does not move the rows',
    async () => {
      await show('grid', DESK)
      const row = page.locator('tr[data-row-id]').first()
      await row.waitFor()
      assert.equal(await page.getByText('0', { exact: true }).count(), 0)
      const before = await row.boundingBox()
      await row.locator('td[data-field-name]').first().click()
      await page
        .getByText('selected', { exact: true })
        .filter({ visible: true })
        .first()
        .waitFor()
      const after = await row.boundingBox()
      assert.equal(after?.y, before?.y)
    },
  ],
  [
    'a finger resizes a column',
    async () => {
      await show('grid', DESK)
      const header = page.locator('th[data-column-header="f0"]')
      const handle = header.locator('[data-action="resize-handle"]')
      const grip = await handle.boundingBox()
      const before = await header.boundingBox()
      assert.ok(grip && before)
      const x = grip.x + grip.width / 2
      const y = grip.y + grip.height / 2
      const session = await page.context().newCDPSession(page)
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at = x) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x: at, y }],
        })
      await touch('touchStart')
      await touch('touchMove', x + 30)
      await touch('touchMove', x + 60)
      await touch('touchEnd')
      await page.waitForFunction(
        ([css, width]) => {
          const node = document.querySelector(String(css))
          return (
            node && node.getBoundingClientRect().width >= Number(width) + 50
          )
        },
        ['th[data-column-header="f0"]', before.width]
      )
    },
  ],
  [
    'a year typed key by key is kept and reported once',
    async () => {
      await show('dates')
      const input = page.locator('input[type="date"]')
      const box = await input.boundingBox()
      assert.ok(box)
      // The year is the last of the three segments in this locale.
      await input.focus()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.type('2026', { delay: 30 })
      assert.equal(await input.inputValue(), '2026-12-10')
      assert.equal(
        await page.locator('output').innerText(),
        '["Thu Dec 10 2026"]'
      )
    },
  ],
]

let failed = 0
try {
  for (const [name, run] of cases) {
    errors.length = 0
    try {
      await run()
      assert.deepEqual(errors, [])
      console.log(`✓ ${name}`)
    } catch (error) {
      failed += 1
      console.error(
        `✗ ${name}\n  ${String(error)}\n  page errors: ${errors.join('; ') || 'none'}`
      )
    }
  }
} finally {
  await fixture.close()
}
if (failed > 0) {
  console.error(`\ntest-phone-layout FAILED: ${failed} of ${cases.length}`)
  process.exit(1)
}
console.log(`test-phone-layout: ${cases.length} checks passed`)
