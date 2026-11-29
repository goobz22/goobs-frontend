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

// ---------------------------------------------------------------------------
// Edit drafts follow the record (code review of goobs-frontend#87). Each field
// holds the stored value from props, the value this form last wrote
// successfully (until the host's props change), and the user's own draft.
// ---------------------------------------------------------------------------
type CaseUpdateCall = { updateType: string; description: string }
async function rerender(values: InlineShowTaskProps) {
  await act(async () => root!.render(createElement(InlineShowTask, values)))
}
function buttonContaining(text: string): HTMLButtonElement {
  const found = Array.from(host!.querySelectorAll('button')).find(node =>
    node.textContent?.includes(text)
  )
  if (!found) throw new Error('Expected visible button containing: ' + text)
  return found
}
async function clickElement(element: Element | null) {
  if (!element) throw new Error('Expected element to click')
  await act(async () => (element as HTMLElement).click())
}
const article = { _id: 'kb-reset', articleTitle: 'Reset password' }
function withKnowledgebase(values: InlineShowTaskProps): InlineShowTaskProps {
  return { ...values, knowledgebaseArticleOptions: [article], knowledgebaseArticles: [] }
}
async function linkArticleFromKnowledgebaseTab() {
  await click('Knowledgebase')
  await clickElement(
    host!.querySelector('[aria-label^="View article: Reset password"]')
  )
  await act(async () => buttonContaining('Link to Case').click())
}
const alertText = () => host!.querySelector('[role="alert"]')?.textContent ?? ''

test('an untouched field follows a change made elsewhere while editing; Save never writes the old value back', async () => {
  const calls: Record<string, unknown>[] = []
  const caseUpdates: CaseUpdateCall[] = []
  const base = {
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    onCaseUpdate: (_taskId: string, update: CaseUpdateCall) => {
      caseUpdates.push(update)
    },
  }
  await mount(base)
  await click('Edit')
  // Another user reopens the task while this one is editing.
  await rerender({
    ...base,
    status: 'Open',
    subStatus: 'Ready',
    statusId: 'open',
    substatusId: 'open-ready',
  })
  await click('Save')
  expect(calls).toHaveLength(1)
  expect(calls[0]).toHaveProperty('statusId', 'open')
  expect(calls[0]).toHaveProperty('substatusId', 'open-ready')
  expect(caseUpdates.filter(u => u.updateType === 'status_change')).toEqual([])
})

test('a refused resolution save is announced while the sidebar is collapsed', async () => {
  await mount(
    props(async () => {
      throw new Error('Task update refused')
    })
  )
  await clickElement(host!.querySelector('[aria-label="Collapse sidebar"]'))
  await click('Resolution')
  await click('+ Add Resolution')
  await click('Save Resolution')
  expect(alertText()).toContain('Task update refused')
})

test('Edit right after linking an article keeps the article on the next Save', async () => {
  const calls: Record<string, unknown>[] = []
  await mount(
    withKnowledgebase(
      props(value => {
        calls.push(value as Record<string, unknown>)
      })
    )
  )
  await linkArticleFromKnowledgebaseTab()
  expect(calls[0]).toHaveProperty('articleIds', ['kb-reset'])
  // The host has not refreshed knowledgebaseArticles yet.
  expect(buttonContaining('Unlink from Case')).toBeTruthy()
  await click('Edit')
  await click('Save')
  expect(calls).toHaveLength(2)
  expect(calls[1]).toHaveProperty('articleIds', ['kb-reset'])
})

test('Edit is unavailable while a knowledge-base link save is pending', async () => {
  let finish: (() => void) | undefined
  await mount(
    withKnowledgebase(
      props(() => new Promise<void>(resolve => (finish = resolve)))
    )
  )
  await linkArticleFromKnowledgebaseTab()
  expect(button('Edit').disabled).toBe(true)
  await clickElement(button('Edit'))
  expect(host!.querySelector('[data-action="save"]')).toBeNull()
  await act(async () => finish!())
  expect(button('Edit').disabled).toBe(false)
})

test('a case-history failure after a successful save is not reported as a failed save', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    onCaseUpdate: () => {
      throw new Error('history service down')
    },
  })
  await click('Resolution')
  await click('+ Add Resolution')
  await click('Save Resolution')
  expect(calls).toHaveLength(1)
  // The write succeeded: the editor closes instead of inviting a duplicate retry.
  expect(Array.from(host!.querySelectorAll('button')).some(b => b.textContent?.includes('Save Resolution'))).toBe(false)
  expect(alertText()).toContain('saved')
  expect(alertText()).toContain('history service down')
})

test('an asynchronous case-history rejection is reported, never left unhandled', async () => {
  await mount({
    ...withKnowledgebase(props(() => {})),
    onCaseUpdate: async () => {
      throw new Error('history write rejected')
    },
  })
  await linkArticleFromKnowledgebaseTab()
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
  expect(alertText()).toContain('saved')
  expect(alertText()).toContain('history write rejected')
})

// Internal notes editors (company and customer records) share the task
// write boundary: awaited, single-flight, refusal kept with the draft.
function typeInto(selector: string, text: string) {
  const area = host!.querySelector<HTMLTextAreaElement>(selector)
  if (!area) throw new Error('Expected textarea: ' + selector)
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    'value'
  )!.set!
  setValue.call(area, text)
  area.dispatchEvent(new Event('input', { bubbles: true }))
}
const notesEditors = [
  {
    kind: 'company',
    textarea: 'textarea[aria-label="Internal company notes"]',
    withNotes: (values: InlineShowTaskProps, onUpdate: (id: string, notes: string) => Promise<void> | void) => ({
      ...values,
      associatedCompanyId: 'company-1',
      companyInternalNotes: 'Old note',
      onUpdateCompanyNotes: onUpdate,
    }),
  },
  {
    kind: 'customer',
    textarea: 'textarea[aria-label="Internal customer notes"]',
    withNotes: (values: InlineShowTaskProps, onUpdate: (id: string, notes: string) => Promise<void> | void) => ({
      ...values,
      associatedCustomerId: 'customer-1',
      customerInternalNotes: 'Old note',
      onUpdateCustomerNotes: onUpdate,
    }),
  },
] as const

for (const editor of notesEditors) {
  test(`a refused ${editor.kind}-notes save keeps the editor and the draft, and is announced`, async () => {
    await mount(
      editor.withNotes(props(() => {}), async () => {
        throw new Error('Notes refused')
      })
    )
    await click('Edit Note')
    typeInto(editor.textarea, 'New note')
    await act(async () => {})
    await click('Save Note')
    expect(alertText()).toContain('Notes refused')
    expect(host!.querySelector<HTMLTextAreaElement>(editor.textarea)?.value).toBe('New note')
  })

  test(`a pending ${editor.kind}-notes save stays open, writes once, and the saved note shows before the host refreshes`, async () => {
    const writes: string[] = []
    let finish: (() => void) | undefined
    await mount(
      editor.withNotes(props(() => {}), (_id, notes) => {
        writes.push(notes)
        return new Promise<void>(resolve => (finish = resolve))
      })
    )
    await click('Edit Note')
    typeInto(editor.textarea, 'New note')
    await act(async () => {})
    await click('Save Note')
    expect(button('Save Note').disabled).toBe(true)
    await click('Save Note')
    expect(writes).toEqual(['New note'])
    await act(async () => finish!())
    // The host has not refreshed the notes prop: the saved note still shows.
    expect(host!.textContent).toContain('New note')
    await click('Edit Note')
    expect(host!.querySelector<HTMLTextAreaElement>(editor.textarea)?.value).toBe('New note')
  })
}

// ---------------------------------------------------------------------------
// Code review round 2 of goobs-frontend#87.
// ---------------------------------------------------------------------------
const editControlLabels = ['Queue', 'Region', 'Status', 'Substatus', 'Topics', 'KB Articles']
function editControl(label: string): HTMLElement {
  const found = host!.querySelector<HTMLElement>(`[role="combobox"][aria-label="${label}"]`)
  if (!found) throw new Error('Expected edit control: ' + label)
  return found
}
const isReadOnly = (control: HTMLElement) =>
  control instanceof HTMLButtonElement ? control.disabled : control.tabIndex === -1

test('every edit control is read-only while a Save is pending', async () => {
  let finish: (() => void) | undefined
  await mount({
    ...withKnowledgebase(props(() => new Promise<void>(resolve => (finish = resolve)))),
    topicOptions: [{ _id: 'topic-1', topic: 'Billing' }],
  })
  await click('Edit')
  expect(editControlLabels.filter(label => isReadOnly(editControl(label)))).toEqual([])
  await click('Save')
  // A change made now would never be sent, yet would be kept as saved.
  expect(editControlLabels.filter(label => !isReadOnly(editControl(label)))).toEqual([])
  await act(async () => finish!())
})

test('linking an article while editing keeps the unsaved article selection, and Save sends both', async () => {
  const calls: Record<string, unknown>[] = []
  const rotate = { _id: 'kb-rotate', articleTitle: 'Rotate keys' }
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    knowledgebaseArticleOptions: [article, rotate],
  })
  await click('Edit')
  await clickElement(editControl('KB Articles'))
  await clickElement(
    Array.from(document.querySelectorAll('[role="option"]')).find(option =>
      option.textContent?.includes('Rotate keys')
    ) ?? null
  )
  await linkArticleFromKnowledgebaseTab()
  expect(calls[0]).toHaveProperty('articleIds', ['kb-reset'])
  expect(editControl('KB Articles').textContent).toContain('Rotate keys')
  expect(editControl('KB Articles').textContent).toContain('Reset password')
  await click('Save')
  expect(calls).toHaveLength(2)
  expect([...(calls[1]!.articleIds as string[])].sort()).toEqual(['kb-reset', 'kb-rotate'])
})

test('a refusal with no message is still announced', async () => {
  await mount(
    props(async () => {
      throw new Error()
    })
  )
  await click('Edit')
  await click('Save')
  expect(alertText()).toContain('Unable to save task changes')
})

test('an empty stored status id falls back to the status label, like a missing one', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    statusId: '',
    substatusId: '',
  })
  await click('Edit')
  await click('Save')
  expect(calls[0]).toHaveProperty('statusId', 'closed')
  expect(calls[0]).toHaveProperty('substatusId', 'closed-ready')
})

test('stored ids decide which same-named article, topic, queue and region the task has', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    knowledgebaseArticleOptions: [
      { _id: 'kb-1', articleTitle: 'Reset password' },
      { _id: 'kb-2', articleTitle: 'Reset password' },
    ],
    knowledgebaseArticles: ['Reset password'],
    articleIds: ['kb-2'],
    topicOptions: [
      { _id: 'topic-1', topic: 'Billing' },
      { _id: 'topic-2', topic: 'Billing' },
    ],
    topics: ['Billing'],
    topicIds: ['topic-2'],
    schedulingQueueOptions: [
      { _id: 'queue-1', queueName: 'Support' },
      { _id: 'queue-2', queueName: 'Support' },
    ],
    schedulingQueue: 'Support',
    schedulingQueueId: 'queue-2',
    regionOptions: [
      { _id: 'region-1', regionName: 'East' },
      { _id: 'region-2', regionName: 'East' },
    ],
    region: 'East',
    regionId: 'region-2',
  })
  await click('Edit')
  await click('Save')
  expect(calls[0]).toMatchObject({
    articleIds: ['kb-2'],
    topicIds: ['topic-2'],
    schedulingQueueId: 'queue-2',
    regionId: 'region-2',
  })
})

// Code review round 3 of goobs-frontend#87.
test('empty stored topic and article id lists fall back to the labels', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    topicOptions: [{ _id: 'topic-1', topic: 'Billing' }],
    topics: ['Billing'],
    topicIds: [],
    knowledgebaseArticleOptions: [article],
    knowledgebaseArticles: ['Reset password'],
    articleIds: [],
  })
  await click('Edit')
  await click('Save')
  expect(calls[0]).toMatchObject({ topicIds: ['topic-1'], articleIds: ['kb-reset'] })
})

test('a label-only status that names two parents is never cleared by an unrelated save', async () => {
  const calls: Record<string, unknown>[] = []
  const {
    statusId: _statusId,
    substatusId: _substatusId,
    ...legacy
  } = props(value => {
    calls.push(value as Record<string, unknown>)
  })
  await mount({
    ...withKnowledgebase(legacy),
    statusOptions: [...statuses, { _id: 'closed-2', status: 'Closed' }],
  })
  await click('Edit')
  await click('Save')
  expect(calls[0]).not.toHaveProperty('statusId')
  expect(calls[0]).not.toHaveProperty('substatusId')
  await linkArticleFromKnowledgebaseTab()
  expect(calls[1]).toHaveProperty('articleIds', ['kb-reset'])
  expect(calls[1]).not.toHaveProperty('statusId')
  expect(calls[1]).not.toHaveProperty('substatusId')
})

test('a host refresh that lands while a save is pending wins over the value the form sent', async () => {
  const calls: Record<string, unknown>[] = []
  let finish: (() => void) | undefined
  const base = {
    ...props(value => {
      calls.push(value as Record<string, unknown>)
      if (calls.length === 1) return new Promise<void>(resolve => (finish = resolve))
    }),
    regionOptions: [
      { _id: 'region-1', regionName: 'East' },
      { _id: 'region-2', regionName: 'West' },
    ],
    region: 'East',
    regionId: 'region-1',
  }
  await mount(base)
  await click('Edit')
  await click('Save')
  // Another user moves the task to West; the host refreshes mid-write.
  await rerender({ ...base, region: 'West', regionId: 'region-2' })
  await act(async () => finish!())
  await click('Edit')
  await click('Save')
  expect(calls[1]).toHaveProperty('regionId', 'region-2')
})
