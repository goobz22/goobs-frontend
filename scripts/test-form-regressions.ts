/** Real React + DOM regressions. Set GOOBS_CDP_URL to reuse an isolated browser. */
import assert from 'node:assert/strict'
import { browserFixture, fixtureImport } from './browser-fixture'

const fixture = await browserFixture(
  [
    `import React from ${fixtureImport('node_modules/react/index.js')}`,
    `import {createRoot} from ${fixtureImport('node_modules/react-dom/client.js')}`,
    `import {AuditHarness} from ${fixtureImport('src/components/Form/FormRegression.stories.tsx')}`,
    `import ComplexEditor from ${fixtureImport('src/components/ComplexTextEditor/index.tsx')}`,
    `import articleStyles from ${fixtureImport('src/components/ProjectBoard/forms/AddTask/AddTask.module.css')}`,
    `const RichPreview=React.lazy(()=>import(${fixtureImport('src/components/ComplexTextEditor/RichHtmlPreview.tsx')}))`,
    `createRoot(document.getElementById('root')).render(React.createElement(React.Fragment, null, React.createElement(AuditHarness),
    React.createElement('section', {id:'editor-audit'}, React.createElement(ComplexEditor, {editorType:'complex',initialMode:'simple',initialValue:'A & B < C',label:'Mode round trip'})),
    React.createElement('section', {id:'sanitizer-audit'}, React.createElement(ComplexEditor, {editorType:'rich',label:'HTML audit',initialValue:'<p style="text-align:center"><b>Safe</b> <a href="java&#x73;cript:window.__auditXss=true">encoded link</a></p>'})),
    React.createElement('section', {id:'preview-short',style:{width:240}}, React.createElement(React.Suspense,{fallback:'Loading short preview'},React.createElement(RichPreview,{value:'<p>Short preview</p>'}))),
    React.createElement('section', {id:'preview-audit',style:{width:240}}, React.createElement(React.Suspense,{fallback:'Loading preview'},React.createElement(RichPreview,{className:articleStyles.articleFieldTextPreWrap,value:'<p><b>Preview safe</b> <a href="java&#x73;cript:window.__previewXss=true">preview link</a></p><img width="3000" height="20" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="><pre>'+ 'x'.repeat(8192)+'</pre>'})))))`,
  ].join('\n')
)
const { page } = fixture
const pageErrors = fixture.errors
let failures = 0
const cases: [string, () => Promise<void>][] = [
  [
    'deferred HTML preview sanitizes URLs and makes overflowing content keyboard reachable',
    async () => {
      const preview = page.locator('#preview-audit > div')
      await preview.locator('b').waitFor()
      assert.equal(await preview.locator('b').innerText(), 'Preview safe')
      const link = preview.getByText('preview link')
      assert.equal(await link.getAttribute('href'), null)
      await link.evaluate(element => (element as HTMLAnchorElement).click())
      assert.equal(await page.evaluate('window.__previewXss === true'), false)
      const dimensions = await preview.evaluate(element => {
        const image = element.querySelector('img')!
        return {
          width: element.clientWidth,
          scrollWidth: element.scrollWidth,
          imageWidth: image.getBoundingClientRect().width,
        }
      })
      assert.equal(dimensions.imageWidth <= dimensions.width, true)
      assert.equal(dimensions.scrollWidth > dimensions.width, true)
      await page.waitForFunction(
        () =>
          document
            .querySelector('#preview-audit > div')
            ?.getAttribute('tabindex') === '0'
      )
      assert.equal(await preview.getAttribute('role'), 'group')
      assert.equal(await preview.getAttribute('aria-label'), 'Article content')
      await preview.focus()
      assert.equal(
        await preview.evaluate(element => document.activeElement === element),
        true
      )
      await preview.press('ArrowRight')
      await page.waitForFunction(
        () =>
          (document.querySelector('#preview-audit > div')?.scrollLeft ?? 0) > 0
      )
      const shortPreview = page.locator('#preview-short > div')
      await shortPreview.getByText('Short preview').waitFor()
      assert.equal(await shortPreview.getAttribute('tabindex'), null)
      assert.equal(await shortPreview.getAttribute('role'), null)
      assert.equal(await shortPreview.getAttribute('aria-label'), null)
    },
  ],
  [
    'HTML URL entities are decoded before sanitizing in the browser',
    async () => {
      const rich = page.locator('#sanitizer-audit [contenteditable]')
      const link = rich.getByText('encoded link')
      assert.equal(await link.getAttribute('href'), null)
      await link.evaluate(element => (element as HTMLAnchorElement).click())
      assert.equal(await page.evaluate('window.__auditXss === true'), false)
      assert.equal(await rich.locator('b').innerText(), 'Safe')
      assert.equal(
        await rich
          .locator('p')
          .evaluate(element => (element as HTMLElement).style.textAlign),
        'center'
      )
    },
  ],
  [
    'switching editor modes preserves the entered text',
    async () => {
      const editor = page.locator('#editor-audit')
      await editor
        .getByRole('button', { name: 'Rich Text', exact: true })
        .click()
      assert.equal(
        await editor.locator('[contenteditable]').innerText(),
        'A & B < C'
      )
      await editor.getByRole('button', { name: 'Simple', exact: true }).click()
      assert.equal(await editor.getByRole('textbox').inputValue(), 'A & B < C')
    },
  ],
  [
    'Zod transforms, coercion and defaults reach onSubmit',
    async () => {
      await page.getByRole('button', { name: 'Submit parsed values' }).click()
      await page.waitForFunction(
        () =>
          document.querySelector('[data-testid="submitted"]')?.textContent !==
          'null'
      )
      assert.deepEqual(
        JSON.parse(await page.getByTestId('submitted').innerText()),
        { name: 'Alice', quantity: 12, category: 'general' }
      )
    },
  ],
  [
    'untouched nested object and array errors appear on submit',
    async () => {
      await page.getByRole('button', { name: 'Validate nested fields' }).click()
      assert.equal(
        await page.getByText('Street required', { exact: true }).count(),
        1
      )
      assert.equal(
        await page.getByText('Task required', { exact: true }).count(),
        1
      )
      assert.equal(
        await page
          .getByRole('textbox', { name: 'Street' })
          .getAttribute('aria-invalid'),
        'true'
      )
    },
  ],
  [
    'two collection writes in one event retain both writes',
    async () => {
      await page.getByRole('button', { name: 'Batch updates' }).click()
      assert.deepEqual(
        JSON.parse(await page.getByTestId('collection').innerText()),
        {
          tasks: [
            { label: 'A' },
            { label: 'B' },
            { label: 'C' },
            { label: 'D' },
          ],
          fields: { first: 'one', second: 'two' },
        }
      )
    },
  ],
  [
    'reordering preserves caller data and prior state snapshots',
    async () => {
      await page.getByRole('button', { name: 'Move first item' }).click()
      const original = { tasks: [{ label: 'A' }, { label: 'B' }], fields: {} }
      assert.deepEqual(
        JSON.parse(await page.getByTestId('original').innerText()),
        original
      )
      assert.deepEqual(
        JSON.parse(await page.getByTestId('snapshot').innerText()),
        original
      )
      assert.deepEqual(
        JSON.parse(await page.getByTestId('collection').innerText()),
        { ...original, tasks: [{ label: 'B' }, { label: 'A' }] }
      )
    },
  ],
  [
    'a pending save is single-flight and unlocks on completion',
    async () => {
      const save = page.getByRole('button', { name: 'Start save' })
      await save.evaluate(element => {
        ;(element as HTMLButtonElement).click()
        ;(element as HTMLButtonElement).click()
      })
      await page.waitForFunction(
        () =>
          document.querySelector('[data-testid="pending"]')?.textContent ===
          'true'
      )
      assert.equal(await page.getByTestId('calls').innerText(), '1')
      await save.click()
      assert.equal(await page.getByTestId('calls').innerText(), '1')
      await page.getByRole('button', { name: 'Complete save' }).click()
      await page.waitForFunction(
        () =>
          document.querySelector('[data-testid="pending"]')?.textContent ===
          'false'
      )
      await save.click()
      assert.equal(await page.getByTestId('calls').innerText(), '2')
      await page.getByRole('button', { name: 'Complete save' }).click()
    },
  ],
]
try {
  for (const [name, run] of cases) {
    await page.goto(fixture.url)
    await page.getByRole('button', { name: 'Submit parsed values' }).waitFor()
    try {
      await run()
      console.log(`PASS ${name}`)
    } catch (error) {
      failures++
      console.error(`FAIL ${name}\n${error}`)
    }
  }
  if (pageErrors.length) {
    failures++
    console.error('Browser errors:', pageErrors)
  }
} finally {
  await fixture.close()
}
console.log(
  `${cases.length - failures}/${cases.length} form browser regressions passed`
)
process.exitCode = failures ? 1 : 0
