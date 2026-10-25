import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { InlineShowTask } =
  await import('../../src/components/ProjectBoard/forms/ShowTask/inline')
import type { InlineShowTaskProps } from '../../src/components/ProjectBoard/forms/ShowTask/inline'
let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(async () => GlobalRegistrator.unregister())
const statuses = [
  { _id: 'open', status: 'Open' },
  { _id: 'closed', status: 'Closed' },
]
const children = [
  { _id: 'open-ready', statusId: 'open', subStatus: 'Ready' },
  { _id: 'closed-ready', statusId: 'closed', subStatus: 'Ready' },
]
function props(onEdit: InlineShowTaskProps['onEdit'], reverse = false) {
  return {
    taskId: 'ticket-identity',
    taskTitle: 'Closed task',
    createdBy: 'Staff User',
    description: 'Retained description',
    comments: [],
    caseUpdates: [],
    customerAssigned: '',
    severity: 'Normal',
    schedulingQueue: '',
    region: '',
    status: 'Closed',
    subStatus: 'Ready',
    statusId: 'closed',
    substatusId: 'closed-ready',
    topics: [],
    knowledgebaseArticles: [],
    teamMemberAssigned: '',
    nextActionDate: '',
    currentUserName: 'Staff User',
    productOrService: 'service',
    productServiceName: '',
    productId: '',
    serviceId: '',
    taskAccess: 'write',
    onEdit,
    onComment: () => {},
    onEditComment: () => {},
    onBack: () => {},
    severityOptions: [],
    schedulingQueueOptions: [],
    regionOptions: [],
    statusOptions: statuses,
    subStatusOptions: reverse ? [...children].reverse() : children,
    topicOptions: [],
    knowledgebaseArticleOptions: [],
    teamMemberOptions: [],
    rawServices: [],
    styles: { theme: 'light' },
    meetings: [],
    currentDate: new Date('2026-10-25T12:00:00Z'),
    variant: 'employee',
  } satisfies InlineShowTaskProps
}
async function mount(values: InlineShowTaskProps) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(InlineShowTask, values)))
}
function button(label: string): HTMLButtonElement {
  const found = Array.from(host!.querySelectorAll('button')).find(
    node => node.textContent?.trim() === label
  )
  if (!found) throw new Error('Expected visible button: ' + label)
  return found
}
async function click(label: string) {
  await act(async () => button(label).click())
}
for (const reverse of [false, true]) {
  test(`real editor retains the stored child independently of catalog order ${reverse}`, async () => {
    const calls: unknown[] = []
    await mount(
      props(value => {
        calls.push(value)
      }, reverse)
    )
    await click('Edit')
    await click('Save')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toHaveProperty('statusId', 'closed')
    expect(calls[0]).toHaveProperty('substatusId', 'closed-ready')
  })
}
test('Cancel and reopening retains the actual child instead of the first same-named child', async () => {
  const calls: unknown[] = []
  await mount(
    props(value => {
      calls.push(value)
    })
  )
  await click('Edit')
  await click('Cancel')
  await click('Edit')
  await click('Save')
  expect(calls[0]).toHaveProperty('substatusId', 'closed-ready')
})
test('real editor stays pending, retains refusal and retries the same identity once', async () => {
  const calls: unknown[] = []
  const waiting: { resolve: () => void; reject: (error: Error) => void }[] = []
  await mount(
    props(value => {
      calls.push(value)
      const promise = new Promise<void>((resolve, reject) =>
        waiting.push({ resolve, reject })
      )
      void promise.catch(() => {}) // observe the old fire-and-forget baseline without replacing its return
      return promise
    })
  )
  await click('Edit')
  await click('Save')
  expect(button('Save').disabled).toBe(true)
  expect(button('Cancel').disabled).toBe(true)
  await act(async () =>
    waiting.shift()!.reject(new Error('Server refused task update'))
  )
  expect(host!.querySelector('[role="alert"]')?.textContent).toContain(
    'Server refused task update'
  )
  expect(button('Save').disabled).toBe(false)
  await click('Save')
  expect(calls).toHaveLength(2)
  expect(calls[0]).toHaveProperty('substatusId', 'closed-ready')
  expect(calls[1]).toEqual(calls[0])
  await act(async () => waiting.shift()!.resolve())
  expect(button('Edit')).toBeTruthy()
  expect(host!.querySelector('[role="alert"]')).toBeNull()
})

test('legacy label-only consumers resolve the child within the stored parent', async () => {
  const calls: unknown[] = []
  const {
    statusId: _statusId,
    substatusId: _substatusId,
    ...legacy
  } = props(value => {
    calls.push(value)
  })
  await mount(legacy)
  await click('Edit')
  await click('Save')
  expect(calls[0]).toHaveProperty('statusId', 'closed')
  expect(calls[0]).toHaveProperty('substatusId', 'closed-ready')
})

test('stored raw IDs take precedence when presentation labels are stale', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    status: 'Open',
    subStatus: 'Old child label',
  })
  await click('Edit')
  await click('Save')
  expect(calls[0]).toHaveProperty('statusId', 'closed')
  expect(calls[0]).toHaveProperty('substatusId', 'closed-ready')
})
