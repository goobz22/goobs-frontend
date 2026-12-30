import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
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
afterAll(unregisterDom)
const statuses = [
  { _id: 'open', status: 'Open' },
  { _id: 'closed', status: 'Closed' },
]
const children = [
  { _id: 'open-ready', statusId: 'open', subStatus: 'Ready' },
  { _id: 'closed-ready', statusId: 'closed', subStatus: 'Ready' },
  // Only under Closed: picking it is a real change that keeps the parent.
  { _id: 'closed-escalated', statusId: 'closed', subStatus: 'Escalated' },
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
/** A real change for a test about the write itself: Closed -> Open. */
async function changeStatus() {
  await choose('Status', 'Open')
}
/** The id the edit control `label` holds: its selected option's id. */
async function heldId(label: string): Promise<string | null> {
  await clickElement(editControl(label))
  const selected = document.querySelector(
    '[role="option"][aria-selected="true"]'
  )
  const id = selected ? selected.getAttribute('data-option-id') : null
  await clickElement(editControl(label))
  return id
}
const sortedIds = (value: unknown) => [...(value as string[])].sort()
for (const reverse of [false, true]) {
  test(`real editor retains the stored child independently of catalog order ${reverse}`, async () => {
    const calls: unknown[] = []
    await mount(
      props(value => {
        calls.push(value)
      }, reverse)
    )
    await click('Edit')
    // The editor holds the stored pair, not the first same-named child.
    expect(await heldId('Status')).toBe('closed')
    expect(await heldId('Substatus')).toBe('closed-ready')
    await click('Save')
    // Untouched, nothing is written: the host keeps the stored pair.
    expect(calls).toEqual([])
  })
}
test('a new status starts at the host\'s own sub-status, and none can be picked instead', async () => {
  const calls: unknown[] = []
  await mount(
    props(value => {
      calls.push(value)
    })
  )
  await click('Edit')
  await changeStatus()
  expect(editControl('Substatus').textContent).toContain(
    'Default for this status'
  )
  await clickElement(editControl('Substatus'))
  await clickElement(
    document.querySelector<HTMLElement>('[role="option"][data-option-id=""]')!
  )
  await click('Save')
  expect(calls).toEqual([{ statusId: 'open', substatusId: '' }])
})
test('history says a new status left its sub-status to the default', async () => {
  const history: HistoryEntry[] = []
  await mount(withHistory(props(() => {}), history))
  await click('Edit')
  await changeStatus()
  await click('Save')
  expect(history.map(entry => entry.description)).toEqual([
    'Changed status from "Closed" to "Open"',
    'Changed sub-status from "Ready" to "Default for this status"',
  ])
  // Before the host shows its choice, none can still be picked.
  await click('Edit')
  expect(editControl('Substatus').textContent).toContain(
    'Default for this status'
  )
})
test('a new status that has no sub-statuses clears the old one', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    subStatusOptions: children.filter(child => child.statusId !== 'open'),
  })
  await click('Edit')
  await changeStatus()
  await click('Save')
  expect(calls).toEqual([{ statusId: 'open', substatusId: '' }])
})
test('a new status left at its default sends no sub-status', async () => {
  const calls: unknown[] = []
  await mount(
    props(value => {
      calls.push(value)
    })
  )
  await click('Edit')
  await changeStatus()
  await choose('Substatus', 'Ready')
  await choose('Substatus', 'Default for this status')
  await click('Save')
  expect(calls).toEqual([{ statusId: 'open' }])
})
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
  expect(await heldId('Substatus')).toBe('closed-ready')
  expect(calls).toEqual([])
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
  await choose('Substatus', 'Escalated')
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
  expect(calls[0]).toHaveProperty('substatusId', 'closed-escalated')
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
  expect(await heldId('Status')).toBe('closed')
  expect(await heldId('Substatus')).toBe('closed-ready')
  // A real change within the parent: the write keeps the resolved parent.
  await choose('Substatus', 'Escalated')
  await click('Save')
  expect(calls[0]).toHaveProperty('statusId', 'closed')
  expect(calls[0]).toHaveProperty('substatusId', 'closed-escalated')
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
  expect(await heldId('Status')).toBe('closed')
  expect(await heldId('Substatus')).toBe('closed-ready')
  // A real change within the parent: the write keeps the resolved parent.
  await choose('Substatus', 'Escalated')
  await click('Save')
  expect(calls[0]).toHaveProperty('statusId', 'closed')
  expect(calls[0]).toHaveProperty('substatusId', 'closed-escalated')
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
  // The editor follows the record ...
  expect(await heldId('Substatus')).toBe('open-ready')
  await click('Save')
  // ... and nothing untouched is written: the old value is never written
  // back, and the host keeps the new one.
  expect(calls).toEqual([])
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
  typeInto('#resolution-writeup', 'Restarted service')
  await act(async () => {})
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
  await changeStatus()
  await click('Save')
  expect(calls).toHaveLength(2)
  // The link is the form's own write the host has not shown yet: the next
  // Save carries it, so a host filling left-out keys cannot drop it.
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
  typeInto('#resolution-writeup', 'Restarted service')
  await act(async () => {})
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
  const area = host!.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector
  )
  if (!area) throw new Error('Expected text field: ' + selector)
  const setValue = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(area),
    'value'
  )!.set!
  // Inside act, so the editor's state update lands before the next assertion
  // (React warned "An update to InlineShowTask ... was not wrapped in act").
  void act(() => {
    setValue.call(area, text)
    area.dispatchEvent(new Event('input', { bubbles: true }))
  })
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
    // Two clicks in one turn, before React re-renders the button disabled:
    // only the synchronous in-flight guard can stop the second.
    await act(async () => {
      button('Save Note').click()
      button('Save Note').click()
    })
    expect(writes).toEqual(['New note'])
    expect(button('Save Note').disabled).toBe(true)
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
const editControlLabels = [
  'Queue',
  'Region',
  'Status',
  'Substatus',
  'Assigned To',
  'Topics',
  'KB Articles',
]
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
  await changeStatus()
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
  await changeStatus()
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
  expect(await heldId('Status')).toBe('closed')
  expect(await heldId('Substatus')).toBe('closed-ready')
  // A real change within the parent: the write keeps the resolved parent.
  await choose('Substatus', 'Escalated')
  await click('Save')
  expect(calls[0]).toHaveProperty('statusId', 'closed')
  expect(calls[0]).toHaveProperty('substatusId', 'closed-escalated')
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
      { _id: 'kb-3', articleTitle: 'Rotate keys' },
    ],
    knowledgebaseArticles: ['Reset password'],
    articleIds: ['kb-2'],
    topicOptions: [
      { _id: 'topic-1', topic: 'Billing' },
      { _id: 'topic-2', topic: 'Billing' },
      { _id: 'topic-3', topic: 'Network' },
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
  expect(await heldId('Queue')).toBe('queue-2')
  expect(await heldId('Region')).toBe('region-2')
  // A change to a list keeps the stored row, not the first same-named one.
  await choose('Topics', 'Network')
  await choose('KB Articles', 'Rotate keys')
  await click('Save')
  expect(sortedIds(calls[0]?.topicIds)).toEqual(['topic-2', 'topic-3'])
  expect(sortedIds(calls[0]?.articleIds)).toEqual(['kb-2', 'kb-3'])
})

// Code review round 3 of goobs-frontend#87.
test('empty stored topic and article id lists fall back to the labels', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    topicOptions: [
      { _id: 'topic-1', topic: 'Billing' },
      { _id: 'topic-3', topic: 'Network' },
    ],
    topics: ['Billing'],
    topicIds: [],
    knowledgebaseArticleOptions: [
      article,
      { _id: 'kb-rotate', articleTitle: 'Rotate keys' },
    ],
    knowledgebaseArticles: ['Reset password'],
    articleIds: [],
  })
  await click('Edit')
  await choose('Topics', 'Network')
  await choose('KB Articles', 'Rotate keys')
  await click('Save')
  expect(sortedIds(calls[0]?.topicIds)).toEqual(['topic-1', 'topic-3'])
  expect(sortedIds(calls[0]?.articleIds)).toEqual(['kb-reset', 'kb-rotate'])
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
  expect(calls).toEqual([])
  await linkArticleFromKnowledgebaseTab()
  expect(calls[0]).toHaveProperty('articleIds', ['kb-reset'])
  expect(calls[0]).not.toHaveProperty('statusId')
  expect(calls[0]).not.toHaveProperty('substatusId')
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
      { _id: 'region-3', regionName: 'North' },
    ],
    region: 'East',
    regionId: 'region-1',
  }
  await mount(base)
  await click('Edit')
  await choose('Region', 'West')
  await click('Save')
  expect(calls[0]).toHaveProperty('regionId', 'region-2')
  // Another user moves the task to North; the host refreshes mid-write.
  await rerender({ ...base, region: 'North', regionId: 'region-3' })
  await act(async () => finish!())
  await click('Edit')
  expect(await heldId('Region')).toBe('region-3')
  await click('Save')
  // The form's write lost to the newer value: it is not its own write, so
  // an untouched Save writes nothing (it never re-sends West).
  expect(calls).toHaveLength(1)
})

// ---------------------------------------------------------------------------
// Code review round 4 of goobs-frontend#87.
// ---------------------------------------------------------------------------
async function choose(label: string, option: string) {
  await clickElement(editControl(label))
  await clickElement(
    Array.from(document.querySelectorAll('[role="option"]')).find(
      node => node.textContent?.trim() === option
    ) ?? null
  )
}
/** The value cell of a read-only sidebar row, by its label. */
function sidebarValue(label: string): string | undefined {
  const labelCell = Array.from(host!.querySelectorAll('div')).find(
    node =>
      node.childElementCount === 0 &&
      node.textContent === label &&
      node.nextElementSibling !== null
  )
  return labelCell?.nextElementSibling?.textContent ?? undefined
}

test('a write that settles after the form moved to another task never lands on that task', async () => {
  const calls: Record<string, unknown>[] = []
  let finish: (() => void) | undefined
  const first = withKnowledgebase(
    props(value => {
      calls.push(value as Record<string, unknown>)
      if (calls.length === 1) return new Promise<void>(resolve => (finish = resolve))
    })
  )
  await mount(first)
  await linkArticleFromKnowledgebaseTab()
  // The host keeps the form mounted and opens another task meanwhile.
  await rerender({ ...first, taskId: 'ticket-other', taskTitle: 'Other task' })
  expect(button('Edit').disabled).toBe(false)
  await act(async () => finish!())
  // The other task's link never becomes this task's own write: not shown,
  // and not re-sent with this task's next Save.
  expect(sidebarValue('KB Articles')).not.toBe('Reset password')
  await click('Edit')
  await click('Save')
  expect(calls[1]).not.toHaveProperty('articleIds')
})

test('a refusal that settles after the form moved to another task is not shown on that task', async () => {
  let refuse: ((error: Error) => void) | undefined
  const first = withKnowledgebase(
    props(() => new Promise<void>((_resolve, reject) => (refuse = reject)))
  )
  await mount(first)
  await linkArticleFromKnowledgebaseTab()
  await rerender({ ...first, taskId: 'ticket-other', taskTitle: 'Other task' })
  await act(async () => refuse!(new Error('Link refused')))
  expect(alertText()).toBe('')
})

test('a late case-history failure from an earlier write never shows over a newer one', async () => {
  const history: Array<{ reject: (error: Error) => void }> = []
  await mount({
    ...withKnowledgebase(props(() => {})),
    onCaseUpdate: () =>
      new Promise<void>((_resolve, reject) => history.push({ reject })),
  })
  await linkArticleFromKnowledgebaseTab()
  await act(async () => buttonContaining('Unlink from Case').click())
  expect(history).toHaveLength(2)
  await act(async () => history[0]!.reject(new Error('first history write failed')))
  expect(alertText()).not.toContain('first history write failed')
  await act(async () => history[1]!.reject(new Error('second history write failed')))
  expect(alertText()).toContain('second history write failed')
})

test('a notes save whose case history fails reports it at the notes, not on the task', async () => {
  await mount({
    ...props(() => {}),
    associatedCustomerId: 'customer-1',
    customerInternalNotes: 'Old note',
    onUpdateCustomerNotes: () => {},
    onCaseUpdate: () => {
      throw new Error('history service down')
    },
  })
  await click('Edit Note')
  typeInto('textarea[aria-label="Internal customer notes"]', 'New note')
  await act(async () => {})
  await click('Save Note')
  const alerts = Array.from(host!.querySelectorAll('[role="alert"]'))
  expect(alerts).toHaveLength(1)
  expect(alerts[0]!.textContent).toContain('history service down')
  expect(alerts[0]!.closest('[data-notes="customer"]')).not.toBeNull()
})

test('the read-only sidebar shows what the form saved, before the host refreshes', async () => {
  await mount(withKnowledgebase(props(() => {})))
  await click('Edit')
  await choose('Status', 'Open')
  await click('Save')
  expect(sidebarValue('Status')).toBe('Open')
  await linkArticleFromKnowledgebaseTab()
  expect(sidebarValue('KB Articles')).toBe('Reset password')
  expect(buttonContaining('Knowledgebase').textContent).toContain('(1)')
})

const bookingRequest = {
  _id: 'meeting-1',
  eventTypeName: 'Kickoff',
  attendeeName: 'Pat Attendee',
  attendeeEmail: 'pat@example.com',
  startTime: '2026-10-26T12:00:00Z',
  endTime: '2026-10-26T12:30:00Z',
  status: 'pending' as const,
  location: 'Video Call',
  meetingType: 'video' as const,
  taskId: 'ticket-identity',
}
for (const action of [
  { handler: 'onConfirmMeeting', button: 'Accept' },
  { handler: 'onCancelMeeting', button: 'Decline' },
] as const) {
  test(`a refused meeting ${action.button} is announced and stays retryable`, async () => {
    await mount({
      ...props(() => {}),
      meetings: [bookingRequest],
      [action.handler]: async () => {
        throw new Error('Calendar refused')
      },
    })
    await click('Scheduling')
    await click(action.button)
    expect(alertText()).toContain('Calendar refused')
    expect(button(action.button).disabled).toBe(false)
  })

  test(`a pending meeting ${action.button} writes once`, async () => {
    const writes: string[] = []
    let finish: (() => void) | undefined
    await mount({
      ...props(() => {}),
      meetings: [bookingRequest],
      [action.handler]: (meetingId: string) => {
        writes.push(meetingId)
        return new Promise<void>(resolve => (finish = resolve))
      },
    })
    await click('Scheduling')
    // Two clicks in one turn, before React re-renders the button disabled:
    // only the synchronous in-flight guard can stop the second.
    await act(async () => {
      button(action.button).click()
      button(action.button).click()
    })
    expect(writes).toEqual(['meeting-1'])
    expect(button(action.button).disabled).toBe(true)
    await act(async () => finish!())
  })
}

// ---------------------------------------------------------------------------
// Code review round 5 of goobs-frontend#87, and the multi-lens review.
// ---------------------------------------------------------------------------
type HistoryEntry = { updateType: string; description: string }
function withHistory(values: InlineShowTaskProps, into: HistoryEntry[]): InlineShowTaskProps {
  return {
    ...values,
    onCaseUpdate: (_taskId: string, update: HistoryEntry) => {
      into.push(update)
    },
  }
}

test('two Save clicks in one turn write the task once', async () => {
  const calls: unknown[] = []
  await mount(
    props(value => {
      calls.push(value)
      return new Promise<void>(() => {})
    })
  )
  await click('Edit')
  await changeStatus()
  await act(async () => {
    button('Save').click()
    button('Save').click()
  })
  expect(calls).toHaveLength(1)
})

test('the resolution editor is read-only while its save is pending, and Cancel clears a refusal', async () => {
  let refuse: ((error: Error) => void) | undefined
  await mount(props(() => new Promise<void>((_resolve, reject) => (refuse = reject))))
  await click('Resolution')
  await click('+ Add Resolution')
  typeInto('#resolution-writeup', 'Restarted service')
  await act(async () => {})
  await click('Save Resolution')
  // Text typed now would never be sent, yet would show as the saved resolution.
  const writeup = host!.querySelector<HTMLTextAreaElement>('#resolution-writeup')!
  expect(writeup.readOnly || writeup.disabled).toBe(true)
  for (const label of [
    'Reason for Case Being Opened',
    'Anything We Can Do to Prevent This?',
    'Is This a Recurring Issue With This Customer?',
  ]) {
    expect(isReadOnly(editControl(label))).toBe(true)
  }
  await act(async () => refuse!(new Error('Resolution refused')))
  expect(alertText()).toContain('Resolution refused')
  await click('Cancel')
  expect(alertText()).toBe('')
})

test('a save never hides a sub-status it could not identify and left out', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    substatusId: '',
    subStatus: 'Waiting on customer',
  })
  expect(sidebarValue('Substatus')).toBe('Waiting on customer')
  await click('Edit')
  await click('Save')
  expect(calls[0]).not.toHaveProperty('substatusId')
  expect(sidebarValue('Substatus')).toBe('Waiting on customer')
})

test('a cleared region shows as not set, and history records it as None', async () => {
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      {
        ...props(() => {}),
        regionOptions: [
          { _id: 'region-1', regionName: 'East' },
          { _id: 'region-2', regionName: 'West' },
        ],
        region: 'East',
        regionId: 'region-1',
      },
      history
    )
  )
  await click('Edit')
  await choose('Region', '')
  await click('Save')
  expect(sidebarValue('Region')).toBe('Not set')
  expect(history.map(entry => entry.description)).toContain(
    'Changed region from "East" to "None"'
  )
})

test('a meeting write that settles after the form moved to another task stays with its task', async () => {
  let refuse: ((error: Error) => void) | undefined
  const first = {
    ...props(() => {}),
    meetings: [bookingRequest, { ...bookingRequest, _id: 'meeting-2', taskId: 'ticket-other' }],
    onCancelMeeting: () => new Promise<void>((_resolve, reject) => (refuse = reject)),
  }
  await mount(first)
  await click('Scheduling')
  await click('Decline')
  await rerender({ ...first, taskId: 'ticket-other', taskTitle: 'Other task' })
  // The other task's meeting is not waiting on the first task's write ...
  expect(button('Decline').disabled).toBe(false)
  await act(async () => refuse!(new Error('Calendar refused')))
  // ... and the first task's refusal is not shown on it.
  expect(alertText()).toBe('')
})

test("a refusal that settles for an earlier task never replaces the shown task's own", async () => {
  let refuseFirst: ((error: Error) => void) | undefined
  let writes = 0
  const first = withKnowledgebase(
    props(() => {
      writes++
      // The first task's link waits; the other task's Save is refused.
      if (writes === 1)
        return new Promise<void>((_resolve, reject) => (refuseFirst = reject))
      return Promise.reject(new Error('Other task refused'))
    })
  )
  await mount(first)
  await linkArticleFromKnowledgebaseTab()
  await rerender({ ...first, taskId: 'ticket-other', taskTitle: 'Other task' })
  await click('Edit')
  await changeStatus()
  await click('Save')
  expect(alertText()).toContain('Other task refused')
  await act(async () => refuseFirst!(new Error('Link refused')))
  expect(alertText()).toContain('Other task refused')
  expect(alertText()).not.toContain('Link refused')
})

test('the customer status picker writes once and never carries a pending change to another ticket', async () => {
  const writes: string[] = []
  let refuse: ((error: Error) => void) | undefined
  const customer = {
    ...props(() => {}),
    variant: 'customer' as const,
    customerAllowedStatuses: [statuses[0]!],
    customerAllowedSubStatuses: [],
    onCustomerSetStatus: (args: { taskId: string }) => {
      writes.push(args.taskId)
      return new Promise<void>((_resolve, reject) => (refuse = reject))
    },
  }
  await mount(customer)
  await clickElement(
    host!.querySelector('[role="combobox"][aria-label^="Change status"]')
  )
  await clickElement(
    Array.from(document.querySelectorAll('[role="option"]')).find(
      node => node.textContent?.trim() === 'Open'
    ) ?? null
  )
  await act(async () => {
    button('Update status').click()
    button('Update status').click()
  })
  expect(writes).toEqual(['ticket-identity'])
  await rerender({ ...customer, taskId: 'ticket-other' })
  await act(async () => refuse!(new Error('Status refused')))
  expect(alertText()).not.toContain('Status refused')
})

test('an ambiguous label-only field is never written unless the user changes it', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...withKnowledgebase(
      props(value => {
        calls.push(value as Record<string, unknown>)
      })
    ),
    topicOptions: [
      { _id: 'topic-1', topic: 'Billing' },
      { _id: 'topic-2', topic: 'Billing' },
    ],
    topics: ['Billing'],
    schedulingQueueOptions: [
      { _id: 'queue-1', queueName: 'Support' },
      { _id: 'queue-2', queueName: 'Support' },
    ],
    schedulingQueue: 'Support',
  })
  await click('Edit')
  await click('Save')
  // A guess would tag the task with a second Billing topic, or move it to
  // the wrong Support queue: nothing untouched is written.
  expect(calls).toEqual([])
  await linkArticleFromKnowledgebaseTab()
  expect(calls[0]).toHaveProperty('articleIds', ['kb-reset'])
  expect(calls[0]).not.toHaveProperty('topicIds')
  expect(calls[0]).not.toHaveProperty('schedulingQueueId')
})

test('a knowledge-base link on article titles that match several articles is refused, not guessed', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    knowledgebaseArticleOptions: [
      article,
      { _id: 'kb-reset-2', articleTitle: 'Reset password' },
      { _id: 'kb-rotate', articleTitle: 'Rotate keys' },
    ],
    knowledgebaseArticles: ['Reset password'],
  })
  await click('Knowledgebase (1)')
  await clickElement(host!.querySelector('[aria-label^="View article: Rotate keys"]'))
  await act(async () => buttonContaining('Link to Case').click())
  expect(calls).toEqual([])
  expect(alertText()).toContain('more than one article')
})

// ---------------------------------------------------------------------------
// Code review round 6 of goobs-frontend#87: per-task state follows the task.
// ---------------------------------------------------------------------------
const hasButton = (label: string) =>
  Array.from(host!.querySelectorAll('button')).some(
    node => node.textContent?.trim() === label
  )
const otherTask = (values: InlineShowTaskProps): InlineShowTaskProps => ({
  ...values,
  taskId: 'ticket-other',
  taskTitle: 'Other task',
})

test('opening another task closes every editor the last task had open', async () => {
  const values = notesEditors[0].withNotes(
    props(() => new Promise<void>(() => {})),
    () => {}
  )
  await mount(values)
  await click('Edit Note')
  await click('Edit')
  await click('Save')
  await rerender(otherTask(values))
  // Nobody opened an editor on this task.
  expect(hasButton('Save')).toBe(false)
  expect(hasButton('Edit')).toBe(true)
  expect(host!.querySelector(notesEditors[0].textarea)).toBeNull()
})

test('the resolution editor never stays open on another task', async () => {
  const values = props(() => {})
  await mount(values)
  await click('Resolution')
  await click('+ Add Resolution')
  await rerender(otherTask(values))
  expect(host!.querySelector('#resolution-writeup')).toBeNull()
})

test('Cancel never shows an unsaved resolution as saved', async () => {
  await mount(props(() => {}))
  await click('Resolution')
  await click('+ Add Resolution')
  typeInto('#resolution-writeup', 'Draft text')
  await act(async () => {})
  await click('Cancel')
  expect(host!.textContent).not.toContain('Draft text')
  expect(hasButton('+ Add Resolution')).toBe(true)
})

test('another task never shows or saves the last task resolution', async () => {
  const calls: Record<string, unknown>[] = []
  const values = props(value => {
    calls.push(value as Record<string, unknown>)
  })
  await mount(values)
  await click('Resolution')
  await click('+ Add Resolution')
  typeInto('#resolution-writeup', 'Restarted service')
  await act(async () => {})
  await click('Save Resolution')
  expect(host!.textContent).toContain('Restarted service')
  await rerender(otherTask(values))
  expect(host!.textContent).not.toContain('Restarted service')
  expect(hasButton('+ Add Resolution')).toBe(true)
  await click('+ Add Resolution')
  expect(host!.querySelector<HTMLTextAreaElement>('#resolution-writeup')?.value).toBe('')
})

test("a stored resolution is shown, and edited from the host's values", async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    resolutionReason: 'Hardware failure',
    resolutionPrevention: 'Replace annually',
    resolutionRecurring: 'No',
    resolutionWriteup: 'Stored fix',
  })
  await click('Resolution')
  expect(host!.textContent).toContain('Stored fix')
  expect(host!.textContent).toContain('Hardware failure')
  await click('Edit Resolution')
  expect(host!.querySelector<HTMLTextAreaElement>('#resolution-writeup')?.value).toBe(
    'Stored fix'
  )
  typeInto('#resolution-writeup', 'Stored fix, verified')
  await act(async () => {})
  await click('Save Resolution')
  expect(calls.at(-1)).toEqual({
    resolutionReason: 'Hardware failure',
    resolutionPrevention: 'Replace annually',
    resolutionRecurring: 'No',
    resolutionWriteup: 'Stored fix, verified',
  })
  // The host has not refreshed its props: the saved resolution still shows.
  expect(host!.textContent).toContain('Stored fix, verified')
})

test('a comment draft never follows the form to another task', async () => {
  const values = props(() => {})
  await mount(values)
  await click('Comments')
  typeInto('textarea[placeholder^="Add a"]', 'Draft reply for the first task')
  await act(async () => {})
  await rerender(otherTask(values))
  expect(host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value).toBe(
    ''
  )
})

test('the meeting form never follows the form to another task', async () => {
  const values = {
    ...props(() => {}),
    meetings: [],
    onScheduleMeeting: () => {},
  }
  await mount(values)
  await click('Scheduling')
  await click('Schedule Meeting')
  expect(host!.querySelector('#meeting-title')).not.toBeNull()
  await rerender(otherTask(values))
  expect(host!.querySelector('#meeting-title')).toBeNull()
})

test('a knowledge-base search never follows the form to another task', async () => {
  const values = withKnowledgebase(props(() => {}))
  await mount(values)
  await click('Knowledgebase')
  const search = () =>
    host!.querySelector<HTMLInputElement>('input[placeholder^="Search by title"]')
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )!.set!
  await act(async () => {
    setValue.call(search()!, 'reset')
    search()!.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(search()?.value).toBe('reset')
  await rerender(otherTask(values))
  expect(search()?.value ?? '').toBe('')
})

test('a stored sub-status of another parent is never written back beside this parent', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    // A stale pair: 'closed-ready' is a child of Closed, not of Open.
    status: 'Open',
    statusId: 'open',
    subStatus: '',
    substatusId: 'closed-ready',
  })
  await click('Edit')
  // The editor holds no sub-status under Open: the stale child is not
  // offered as this parent's, and a status write never carries it.
  expect(await heldId('Substatus')).not.toBe('closed-ready')
  // A real change under Open: the write never carries the stale child.
  await choose('Substatus', 'Ready')
  await click('Save')
  expect(calls[0]).toHaveProperty('statusId', 'open')
  expect(calls[0]).toHaveProperty('substatusId', 'open-ready')
})

test('storedTaskStatusPair accepts a stored sub-status only under its own parent', async () => {
  const { storedTaskStatusPair } = await import(
    '../../src/components/ProjectBoard/utils/storedTaskStatusPair'
  )
  const base = { statuses, subStatuses: children, status: 'Open', subStatus: 'Ready' }
  // Mismatched id, a label that resolves under the parent: the label wins.
  expect(
    storedTaskStatusPair({ ...base, statusId: 'open', substatusId: 'closed-ready' })
  ).toEqual({ statusId: 'open', substatusId: 'open-ready' })
  // Mismatched id, no label: nothing identifies it.
  expect(
    storedTaskStatusPair({ ...base, subStatus: '', statusId: 'open', substatusId: 'closed-ready' })
  ).toEqual({ statusId: 'open', substatusId: '' })
  // A matching id is kept.
  expect(
    storedTaskStatusPair({ ...base, statusId: 'closed', substatusId: 'closed-ready' })
  ).toEqual({ statusId: 'closed', substatusId: 'closed-ready' })
})

// Code review round 12 of goobs-frontend#87: a stored status id the catalog
// does not have counts as no id, like a stale sub-status id.
test('storedTaskStatusPair falls back to the label for a status id the catalog does not have', async () => {
  const { storedTaskStatusPair } = await import(
    '../../src/components/ProjectBoard/utils/storedTaskStatusPair'
  )
  expect(
    storedTaskStatusPair({
      statuses,
      subStatuses: children,
      status: 'Open',
      subStatus: 'Ready',
      statusId: 'deleted-id',
    })
  ).toEqual({ statusId: 'open', substatusId: 'open-ready' })
})

test("history names a sub-status this form left to the host as the default, not the host's stale label", async () => {
  const history: HistoryEntry[] = []
  await mount(withHistory(props(() => {}), history))
  // Save 1: a new status leaves its sub-status to the host; the host does not refresh.
  await click('Edit')
  await choose('Status', 'Open')
  await click('Save')
  // Save 2: a sub-status under the new status.
  await click('Edit')
  await choose('Substatus', 'Ready')
  await click('Save')
  expect(history.map(entry => entry.description).at(-1)).toBe(
    'Changed sub-status from "Default for this status" to "Ready"'
  )
})

test('a status left to the host is not sent again by a later Save of another field', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    schedulingQueueOptions: [{ _id: 'queue-1', queueName: 'Support' }],
  })
  await click('Edit')
  await choose('Status', 'Open')
  await click('Save')
  await click('Edit')
  await choose('Queue', 'Support')
  await click('Save')
  expect(calls).toEqual([{ statusId: 'open' }, { schedulingQueueId: 'queue-1' }])
})

test('a new status the host already shows with its own sub-status is not saved over it', async () => {
  const calls: unknown[] = []
  const values = props(value => {
    calls.push(value)
  })
  await mount(values)
  await click('Edit')
  await choose('Status', 'Open')
  // A colleague moves the task there meanwhile, and picks its sub-status.
  await act(async () =>
    root!.render(
      createElement(InlineShowTask, {
        ...values,
        status: 'Open',
        statusId: 'open',
        subStatus: 'Ready',
        substatusId: 'open-ready',
      })
    )
  )
  expect(editControl('Substatus').textContent).toContain('Ready')
  await click('Save')
  expect(calls).toEqual([])
})

test('history records none picked in place of the default sub-status', async () => {
  const history: HistoryEntry[] = []
  await mount(withHistory(props(() => {}), history))
  await click('Edit')
  await choose('Status', 'Open')
  await click('Save')
  await click('Edit')
  await clickElement(editControl('Substatus'))
  await clickElement(
    document.querySelector<HTMLElement>('[role="option"][data-option-id=""]')!
  )
  await click('Save')
  expect(history.map(entry => entry.description).at(-1)).toContain(
    'Changed sub-status from "Default for this status" to '
  )
})

// ---------------------------------------------------------------------------
// Code review round 8 of goobs-frontend#87.
// ---------------------------------------------------------------------------
/** Every announced message, in page order. */
const allAlerts = () =>
  Array.from(host!.querySelectorAll('[role="alert"]'))
    .map(node => node.textContent ?? '')
    .join(' | ')
/** The last button with this label (the main content renders after the sidebar). */
function lastButton(label: string): HTMLButtonElement {
  const found = Array.from(host!.querySelectorAll('button'))
    .filter(node => node.textContent?.trim() === label)
    .at(-1)
  if (!found) throw new Error('Expected visible button: ' + label)
  return found
}

test('cancelling the resolution editor never hides a refused sidebar save', async () => {
  await mount(
    props(async () => {
      throw new Error('Server refused task update')
    })
  )
  await click('Edit')
  await changeStatus()
  await click('Save')
  expect(allAlerts()).toContain('Server refused task update')
  await click('Resolution')
  await click('+ Add Resolution')
  await act(async () => lastButton('Cancel').click())
  expect(host!.querySelector('#resolution-writeup')).toBeNull()
  // The sidebar draft is still open and still unsaved: its refusal stays.
  expect(hasButton('Save')).toBe(true)
  expect(allAlerts()).toContain('Server refused task update')
})

test('opening and cancelling the sidebar editor never hides a refused resolution save', async () => {
  await mount(
    props(async () => {
      throw new Error('Resolution refused')
    })
  )
  await click('Resolution')
  await click('+ Add Resolution')
  typeInto('#resolution-writeup', 'Restarted service')
  await act(async () => {})
  await click('Save Resolution')
  expect(allAlerts()).toContain('Resolution refused')
  await click('Edit')
  await click('Cancel')
  // The resolution draft is still open and still unsaved: its refusal stays.
  expect(host!.querySelector('#resolution-writeup')).not.toBeNull()
  expect(allAlerts()).toContain('Resolution refused')
})

test("history keeps the host's topics when the catalog cannot name them", async () => {
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      {
        ...props(() => {}),
        topics: ['Billing'],
        topicOptions: [{ _id: 'topic-network', topic: 'Network' }],
      },
      history
    )
  )
  await click('Edit')
  await choose('Topics', 'Network')
  await click('Save')
  expect(history.map(entry => entry.description).at(-1)).toBe(
    'Changed topics from "Billing" to "Network"'
  )
})

test("history keeps the host's topics when a stored topic id is not in the catalog", async () => {
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      {
        ...props(() => {}),
        topics: ['Billing'],
        topicIds: ['topic-retired'],
        topicOptions: [{ _id: 'topic-network', topic: 'Network' }],
      },
      history
    )
  )
  await click('Edit')
  await choose('Topics', 'Network')
  await click('Save')
  // The new value keeps the topic the catalog cannot name, and says so.
  expect(history.map(entry => entry.description).at(-1)).toBe(
    'Changed topics from "Billing" to "Unknown, Network"'
  )
})

test('a comment still posting on one task never blocks a comment on another', async () => {
  const posted: string[] = []
  const values: InlineShowTaskProps = {
    ...props(() => {}),
    onComment: (_text: string, forTask: string) => {
      posted.push(forTask)
      return new Promise<void>(() => {})
    },
  }
  await mount(values)
  await click('Comments')
  typeInto('textarea[placeholder^="Add a"]', 'Reply on the first task')
  await act(async () => {})
  await click('Send Comment')
  expect(button('Send Comment').disabled).toBe(true)
  await rerender(otherTask(values))
  expect(button('Send Comment').disabled).toBe(false)
  typeInto('textarea[placeholder^="Add a"]', 'Reply on the other task')
  await act(async () => {})
  await click('Send Comment')
  expect(posted).toEqual(['ticket-identity', 'ticket-other'])
})

test('a comment edit still saving on one task never blocks an edit on another', async () => {
  const edited: string[] = []
  const reply = (id: string) => ({
    _id: id,
    text: 'Original reply',
    createdAt: new Date('2026-10-25T12:00:00Z'),
    createdBy: 'Staff User',
    editHistory: [],
  })
  const values: InlineShowTaskProps = {
    ...props(() => {}),
    comments: [reply('comment-1')],
    onEditComment: (commentId: string) => {
      edited.push(commentId)
      return new Promise<void>(() => {})
    },
  }
  await mount(values)
  await click('Comments')
  await act(async () => lastButton('Edit').click())
  typeInto('textarea[aria-label="Edit comment"]', 'Edited on the first task')
  await act(async () => {})
  await click('Save')
  expect(button('Save').disabled).toBe(true)
  await rerender({ ...otherTask(values), comments: [reply('comment-2')] })
  await act(async () => lastButton('Edit').click())
  expect(button('Save').disabled).toBe(false)
  typeInto('textarea[aria-label="Edit comment"]', 'Edited on the other task')
  await act(async () => {})
  await click('Save')
  expect(edited).toEqual(['comment-1', 'comment-2'])
})

// ---------------------------------------------------------------------------
// Code review round 9 of goobs-frontend#87.
// ---------------------------------------------------------------------------
/** The All Articles grid cards marked linked (the Linked section carries no data-linked). */
const linkedGridCards = (title: string) =>
  Array.from(
    host!.querySelectorAll(`[data-linked="true"][aria-label^="View article: ${title}"]`)
  )

test('the article grid shows a link the form just saved, before the host refreshes', async () => {
  await mount(withKnowledgebase(props(() => {})))
  await linkArticleFromKnowledgebaseTab()
  await act(async () => buttonContaining('Back to Articles').click())
  // The Linked section and the grid agree: the article is linked.
  expect(host!.textContent).toContain('Linked Articles (1)')
  expect(linkedGridCards('Reset password')).toHaveLength(1)
})

test('the article grid marks only the linked one of two same-titled articles', async () => {
  await mount({
    ...props(() => {}),
    knowledgebaseArticleOptions: [
      { _id: 'kb-1', articleTitle: 'Setup' },
      { _id: 'kb-2', articleTitle: 'Setup' },
    ],
    knowledgebaseArticles: ['Setup'],
    articleIds: ['kb-2'],
  })
  await click('Knowledgebase (1)')
  const cards = linkedGridCards('Setup')
  expect(cards).toHaveLength(1)
  // The marked card is the linked one: opening it offers Unlink.
  await clickElement(cards[0] ?? null)
  expect(buttonContaining('Unlink from Case')).toBeTruthy()
})

test('reopening the resolution editor clears the last save message', async () => {
  await mount({
    ...props(() => {}),
    onCaseUpdate: () => {
      throw new Error('history service down')
    },
  })
  await click('Resolution')
  await click('+ Add Resolution')
  typeInto('#resolution-writeup', 'Restarted service')
  await act(async () => {})
  await click('Save Resolution')
  expect(allAlerts()).toContain('history service down')
  await click('Edit Resolution')
  expect(allAlerts()).toBe('')
})

// ---------------------------------------------------------------------------
// Code review round 10 of goobs-frontend#87.
// ---------------------------------------------------------------------------
test('a knowledge-base link sends only the article list, never stale task fields', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...withKnowledgebase(
      props(value => {
        calls.push(value as Record<string, unknown>)
      })
    ),
    // Props the host may not have refreshed: a link must not write them back.
    teamMemberAssigned: 'Former Owner',
    nextActionDate: '2026-10-30',
  })
  await linkArticleFromKnowledgebaseTab()
  expect(calls).toEqual([{ articleIds: ['kb-reset'] }])
})

test('a sidebar Save that links and unlinks articles records each one in the case history', async () => {
  const history: HistoryEntry[] = []
  const rotate = { _id: 'kb-rotate', articleTitle: 'Rotate keys' }
  await mount(
    withHistory(
      {
        ...props(() => {}),
        knowledgebaseArticleOptions: [article, rotate],
        knowledgebaseArticles: ['Reset password'],
        articleIds: ['kb-reset'],
      },
      history
    )
  )
  await click('Edit')
  await choose('KB Articles', 'Rotate keys')
  await click('Save')
  expect(history.map(entry => entry.description)).toContain(
    'Attached knowledge base article: Rotate keys'
  )
  await click('Edit')
  await choose('KB Articles', 'Reset password')
  await click('Save')
  expect(history.map(entry => entry.description)).toContain(
    'Removed knowledge base article: Reset password'
  )
  // The same entries the Knowledgebase tab writes for the same change.
  expect(history.map(entry => entry.updateType)).toEqual(
    expect.arrayContaining(['knowledgebase_attached', 'knowledgebase_removed'])
  )
})

test('a refused article link is shown with its article, never over another tab', async () => {
  await mount(
    withKnowledgebase(
      props(async () => {
        throw new Error('Link refused')
      })
    )
  )
  await linkArticleFromKnowledgebaseTab()
  expect(allAlerts()).toContain('Link refused')
  await click('Comments')
  expect(allAlerts()).not.toContain('Link refused')
  await click('Knowledgebase')
  expect(allAlerts()).toContain('Link refused')
})

test('a refused resolution save is shown with the resolution, never over another tab', async () => {
  await mount(
    props(async () => {
      throw new Error('Resolution refused')
    })
  )
  await click('Resolution')
  await click('+ Add Resolution')
  typeInto('#resolution-writeup', 'Restarted service')
  await act(async () => {})
  await click('Save Resolution')
  expect(allAlerts()).toContain('Resolution refused')
  await click('Comments')
  expect(allAlerts()).not.toContain('Resolution refused')
  await click('Resolution')
  expect(allAlerts()).toContain('Resolution refused')
})

// ---------------------------------------------------------------------------
// Code review round 11 of goobs-frontend#87: a list built from a label that
// names several catalog rows holds every such row, and the form cannot tell
// which one the task has. A change to it would save rows the task never had,
// so it is refused, like the Knowledgebase tab's link over a guessed list.
// ---------------------------------------------------------------------------
test('a topic change over a label that names several topics is refused, not saved with the guess', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    topicOptions: [
      { _id: 'topic-1', topic: 'Billing' },
      { _id: 'topic-2', topic: 'Billing' },
      { _id: 'topic-3', topic: 'Network' },
    ],
    topics: ['Billing'],
  })
  await click('Edit')
  await choose('Topics', 'Network')
  await click('Save')
  // Saved, it would tag the task with topic-2, a Billing topic it never had.
  expect(calls).toEqual([])
  expect(alertText()).toContain('more than one topic')
})

test('an article change over a title that names several articles is refused, not saved with the guess', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    knowledgebaseArticleOptions: [
      article,
      { _id: 'kb-reset-2', articleTitle: 'Reset password' },
      { _id: 'kb-rotate', articleTitle: 'Rotate keys' },
    ],
    knowledgebaseArticles: ['Reset password'],
  })
  await click('Edit')
  await choose('KB Articles', 'Rotate keys')
  await click('Save')
  expect(calls).toEqual([])
  expect(alertText()).toContain('more than one article')
})

test('a Save that leaves an ambiguous topic list alone still saves the rest', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    topicOptions: [
      { _id: 'topic-1', topic: 'Billing' },
      { _id: 'topic-2', topic: 'Billing' },
    ],
    topics: ['Billing'],
    regionOptions: [{ _id: 'region-west', regionName: 'West' }],
  })
  await click('Edit')
  await choose('Region', 'West')
  await click('Save')
  expect(calls).toHaveLength(1)
  expect(calls[0]).toHaveProperty('regionId', 'region-west')
  expect(calls[0]).not.toHaveProperty('topicIds')
})

// ---------------------------------------------------------------------------
// Code review round 12 of goobs-frontend#87: a sidebar Save writes what the
// user changed (and the form's own writes the host has not shown yet), never
// an untouched field: the props may lag a change made elsewhere, which a
// stored value sent back would undo. Title and description have no editor
// here, so they are never written by it.
// ---------------------------------------------------------------------------
test('a Save that changes only the region writes only the region, never a stale assignee or title', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    // What this form was handed. Elsewhere the task has been reassigned and
    // renamed since; the props have not caught up.
    teamMemberAssigned: 'Ann',
    nextActionDate: '2026-11-01',
    regionOptions: [{ _id: 'region-west', regionName: 'West' }],
  })
  await click('Edit')
  await choose('Region', 'West')
  await click('Save')
  expect(calls).toEqual([{ regionId: 'region-west' }])
})

test("a Save re-sends the form's own earlier write the host has not shown yet", async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    regionOptions: [
      { _id: 'region-east', regionName: 'East' },
      { _id: 'region-west', regionName: 'West' },
    ],
    schedulingQueueOptions: [{ _id: 'queue-1', queueName: 'Support' }],
  })
  await click('Edit')
  await choose('Region', 'West')
  await click('Save')
  // The host has not refreshed. A host that fills a left-out key from its
  // own (lagging) copy would undo the region, so the next Save carries it.
  await click('Edit')
  await choose('Queue', 'Support')
  await click('Save')
  expect(calls[1]).toEqual({ regionId: 'region-west', schedulingQueueId: 'queue-1' })
})

test('a customer Save with nothing changed writes nothing', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    variant: 'customer',
  })
  await click('Edit')
  await click('Save')
  expect(calls).toEqual([])
  expect(hasButton('Edit')).toBe(true)
})

// Code review round 13 of goobs-frontend#87: a field written back to the
// value the host shows is not an own write, so later Saves never re-send it
// over a change made elsewhere.
test('a region picked away and back is not written, then never re-sent over a later change', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    regionOptions: [
      { _id: 'region-1', regionName: 'East' },
      { _id: 'region-2', regionName: 'West' },
    ],
    region: 'East',
    regionId: 'region-1',
    schedulingQueueOptions: [
      { _id: 'queue-1', queueName: 'Support' },
      { _id: 'queue-2', queueName: 'Billing' },
    ],
  })
  await click('Edit')
  await choose('Region', 'West')
  await choose('Region', 'East')
  await choose('Queue', 'Support')
  await click('Save')
  // Put back to its stored value, the region is not a change (round 16 of
  // goobs-frontend#87): only the queue is written.
  expect(calls[0]).toEqual({ schedulingQueueId: 'queue-1' })
  // The region elsewhere moves on; the props have not caught up. The next
  // Save changes only the queue, and carries no region to write back.
  await click('Edit')
  await choose('Queue', 'Billing')
  await click('Save')
  expect(calls[1]).not.toHaveProperty('regionId')
  expect(calls[1]).toHaveProperty('schedulingQueueId', 'queue-2')
})

// Code review round 14 of goobs-frontend#87: a label that names no catalog
// row is left out of its list (the editor shows the list a change writes),
// so a Save that sends the list drops it: history must record that removal.
test('a topic the catalog cannot name, dropped by a Save, is recorded as removed', async () => {
  const calls: Record<string, unknown>[] = []
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      {
        ...props(value => {
          calls.push(value as Record<string, unknown>)
        }),
        topics: ['Billing', 'Legacy'],
        topicOptions: [
          { _id: 'topic-billing', topic: 'Billing' },
          { _id: 'topic-network', topic: 'Network' },
        ],
      },
      history
    )
  )
  await click('Edit')
  await choose('Topics', 'Network')
  await click('Save')
  expect(sortedIds(calls[0]?.topicIds)).toEqual(['topic-billing', 'topic-network'])
  expect(history.map(entry => entry.description).at(-1)).toBe(
    'Changed topics from "Billing, Legacy" to "Billing, Network"'
  )
})

test('an article title the catalog cannot name, dropped by a Save, is recorded as removed', async () => {
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      {
        ...props(() => {}),
        knowledgebaseArticles: ['Reset password', 'Retired guide'],
        knowledgebaseArticleOptions: [
          article,
          { _id: 'kb-rotate', articleTitle: 'Rotate keys' },
        ],
      },
      history
    )
  )
  await click('Edit')
  await choose('KB Articles', 'Rotate keys')
  await click('Save')
  const described = history.map(entry => entry.description)
  expect(described).toContain('Removed knowledge base article: Retired guide')
  expect(described).toContain('Attached knowledge base article: Rotate keys')
  expect(described).not.toContain('Removed knowledge base article: Reset password')
})

// Code review round 14 of goobs-frontend#87: Queue and Status, like Region,
// show a cleared value as "Not set" (they showed an empty cell).
test('a cleared queue shows as not set', async () => {
  await mount({
    ...props(() => {}),
    schedulingQueueOptions: [
      { _id: 'queue-1', queueName: 'Support' },
      { _id: 'queue-2', queueName: 'Billing' },
    ],
    schedulingQueue: 'Support',
    schedulingQueueId: 'queue-1',
  })
  await click('Edit')
  await choose('Queue', '')
  await click('Save')
  expect(sidebarValue('Queue')).toBe('Not set')
})

test('a cleared status shows as not set', async () => {
  await mount(props(() => {}))
  await click('Edit')
  await choose('Status', '')
  await click('Save')
  expect(sidebarValue('Status')).toBe('Not set')
})

// Code review round 14 of goobs-frontend#87: the resolution dropdowns save an
// option's code ("technical"), which the saved view and case history showed
// raw. Both name the option; a value that is no code (a host's own text) is
// shown as it is.
test('a saved resolution is shown, and recorded, by its option names', async () => {
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      {
        ...props(() => {}),
        resolutionReason: 'technical',
        resolutionPrevention: 'docs',
        resolutionRecurring: 'first-time',
        resolutionWriteup: 'Stored fix',
      },
      history
    )
  )
  await click('Resolution')
  const shown = host!.textContent ?? ''
  expect(shown).toContain('Technical Issue')
  expect(shown).toContain('Better Documentation')
  expect(shown).toContain('No - First Time')
  expect(shown).not.toContain('technical')
  await click('Edit Resolution')
  typeInto('#resolution-writeup', 'Stored fix, verified')
  await act(async () => {})
  await click('Save Resolution')
  const entry = history.find(item => item.updateType === 'resolution_update')
  expect(entry?.description).toBe('Updated resolution: Technical Issue')
})

test("a saved resolution that is not an option's code is shown as it is", async () => {
  await mount({
    ...props(() => {}),
    resolutionReason: 'Hardware failure',
    resolutionWriteup: 'Stored fix',
  })
  await click('Resolution')
  expect(host!.textContent).toContain('Hardware failure')
})

// Code review round 16 of goobs-frontend#87: a field put back to its stored
// value is not a change. It was (the draft existed), so Save wrote it, and a
// list built from an ambiguous label refused a Save that changed nothing.
test('a topic toggled on and off again is not a change: no write, no refusal', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    topicOptions: [
      { _id: 'topic-1', topic: 'Billing' },
      { _id: 'topic-2', topic: 'Billing' },
      { _id: 'topic-network', topic: 'Network' },
    ],
    topics: ['Billing'],
  })
  await click('Edit')
  await choose('Topics', 'Network')
  // The list stays open after a pick: the same option again takes it off.
  await clickElement(
    Array.from(document.querySelectorAll('[role="option"]')).find(
      node => node.textContent?.trim() === 'Network'
    ) ?? null
  )
  expect(editControl('Topics').textContent).not.toContain('Network')
  await click('Save')
  expect(calls).toEqual([])
  expect(alertText()).toBe('')
  expect(hasButton('Edit')).toBe(true)
})

// Code review round 16 of goobs-frontend#87: a stored queue or region the
// catalog no longer has (deleted) opened the editor blank while the sidebar
// showed its name; the editor shows it, and an untouched Save keeps it.
test('a stored queue the catalog no longer has is shown in the editor by its name', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    schedulingQueueOptions: [{ _id: 'queue-1', queueName: 'Support' }],
    schedulingQueue: 'Tier 2',
    schedulingQueueId: 'queue-retired',
    regionOptions: [{ _id: 'region-1', regionName: 'East' }],
    region: 'Legacy West',
    regionId: 'region-retired',
  })
  await click('Edit')
  expect(editControl('Queue').textContent).toContain('Tier 2')
  expect(editControl('Region').textContent).toContain('Legacy West')
  await choose('Status', 'Open')
  await click('Save')
  expect(calls[0]).not.toHaveProperty('schedulingQueueId')
  expect(calls[0]).not.toHaveProperty('regionId')
  expect(sidebarValue('Queue')).toBe('Tier 2')
})

// Code review round 17 of goobs-frontend#87: link, then unlink before the
// host shows the link; the link's late refresh is catch-up, so the article
// stays unlinked and is never written back.
test("an unlinked article stays unlinked when the link's late refresh lands", async () => {
  const calls: Record<string, unknown>[] = []
  const values = withKnowledgebase(
    props(value => {
      calls.push(value as Record<string, unknown>)
    })
  )
  await mount(values)
  await linkArticleFromKnowledgebaseTab()
  await act(async () => buttonContaining('Unlink from Case').click())
  expect(calls.map(call => call.articleIds)).toEqual([['kb-reset'], []])
  // The host's refresh after the link lands late.
  await rerender({
    ...values,
    knowledgebaseArticles: ['Reset password'],
    articleIds: ['kb-reset'],
  })
  // Still unlinked: linking it again is offered, not unlinking it.
  expect(buttonContaining('Link to Case')).toBeTruthy()
  // The refresh after the unlink.
  await rerender({ ...values, knowledgebaseArticles: [], articleIds: [] })
  expect(buttonContaining('Link to Case')).toBeTruthy()
  expect(calls).toHaveLength(2)
})

// Code review round 17 of goobs-frontend#87: the Status dropdown reports a
// pick of the option already selected, and the handler always cleared the
// sub-status: re-picking the current status wrote an empty sub-status.
test('re-picking the current status keeps its sub-status and writes nothing', async () => {
  const calls: Record<string, unknown>[] = []
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      props(value => {
        calls.push(value as Record<string, unknown>)
      }),
      history
    )
  )
  await click('Edit')
  await choose('Status', 'Closed')
  expect(await heldId('Substatus')).toBe('closed-ready')
  await click('Save')
  expect(calls).toEqual([])
  expect(history).toEqual([])
})

// Code review round 17 of goobs-frontend#87: the Resolution and notes Saves
// wrote and logged with nothing changed (the sidebar Save stopped in round
// 13): a false history entry each time. An unchanged Save closes the editor.
test('a Resolution Save with nothing changed writes nothing and logs nothing', async () => {
  const calls: Record<string, unknown>[] = []
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      props(value => {
        calls.push(value as Record<string, unknown>)
      }),
      history
    )
  )
  await click('Resolution')
  await click('+ Add Resolution')
  await click('Save Resolution')
  expect(calls).toEqual([])
  expect(history).toEqual([])
  expect(hasButton('Save Resolution')).toBe(false)
})

for (const editor of notesEditors) {
  test(`a ${editor.kind}-notes Save with nothing changed writes nothing and logs nothing`, async () => {
    const writes: string[] = []
    const history: HistoryEntry[] = []
    await mount(
      editor.withNotes(withHistory(props(() => {}), history), (_id, notes) => {
        writes.push(notes)
      })
    )
    await click('Edit Note')
    await click('Save Note')
    expect(writes).toEqual([])
    expect(history).toEqual([])
    expect(host!.querySelector(editor.textarea)).toBeNull()
  })
}

// Code review round 18 of goobs-frontend#87: an article title the catalog
// cannot name (a deleted or renamed article) refused every knowledge-base
// link. Such a title is not ambiguous: like the sidebar Save, the link drops
// it and history records the removal. A title naming several articles is
// still refused.
test('a link over an article title the catalog cannot name drops it and records it', async () => {
  const calls: Record<string, unknown>[] = []
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      {
        ...props(value => {
          calls.push(value as Record<string, unknown>)
        }),
        knowledgebaseArticleOptions: [article],
        knowledgebaseArticles: ['Retired guide'],
      },
      history
    )
  )
  // The task lists one article (the title), so the tab shows a count.
  await click('Knowledgebase (1)')
  await clickElement(
    host!.querySelector('[aria-label^="View article: Reset password"]')
  )
  await act(async () => buttonContaining('Link to Case').click())
  expect(alertText()).toBe('')
  expect(calls).toEqual([{ articleIds: ['kb-reset'] }])
  const described = history.map(entry => entry.description)
  expect(described).toContain('Removed knowledge base article: Retired guide')
  expect(described).toContain('Attached knowledge base article: Reset password')
})

test('a link over an article title that names several articles is refused', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    knowledgebaseArticleOptions: [
      article,
      { _id: 'kb-setup-1', articleTitle: 'Setup' },
      { _id: 'kb-setup-2', articleTitle: 'Setup' },
    ],
    knowledgebaseArticles: ['Setup'],
  })
  // The task lists one article (the title), so the tab shows a count.
  await click('Knowledgebase (1)')
  await clickElement(
    host!.querySelector('[aria-label^="View article: Reset password"]')
  )
  await act(async () => buttonContaining('Link to Case').click())
  expect(calls).toEqual([])
  expect(alertText()).toContain('more than one article')
})

// Code review round 20 of goobs-frontend#87: every status pick cleared the
// sub-status, so a status picked away and back (Closed, Open, Closed again)
// kept an empty sub-status: Save wrote it over "Ready" and logged a change
// nobody meant. Picking the stored status again restores its stored
// sub-status, so the pair is back where it was: no change.
test('a status picked away and back restores its sub-status and writes nothing', async () => {
  const calls: Record<string, unknown>[] = []
  const history: HistoryEntry[] = []
  await mount(
    withHistory(
      props(value => {
        calls.push(value as Record<string, unknown>)
      }),
      history
    )
  )
  await click('Edit')
  await choose('Status', 'Open')
  expect(await heldId('Substatus')).not.toBe('closed-ready')
  await choose('Status', 'Closed')
  expect(await heldId('Substatus')).toBe('closed-ready')
  await click('Save')
  expect(calls).toEqual([])
  expect(history).toEqual([])
})

// Code review round 20 of goobs-frontend#87: a task switch resets the task's
// editors and drafts, but the messages the user had already seen stayed: on
// return, "Please retry" (or a meeting form's "Please enter a meeting title")
// showed with nothing left to retry or fix. A switch forgets the left task's
// messages; a refusal that lands after the switch, unseen, is kept for the
// return: it is the only sign that save failed.
test('a refusal seen before a task switch is gone on return; one that lands after it is kept', async () => {
  let refuse: ((error: Error) => void) | undefined
  const first = props(
    () =>
      new Promise<void>((_resolve, reject) => {
        refuse = reject
      })
  )
  await mount(first)
  await click('Edit')
  await changeStatus()
  await click('Save')
  await act(async () => refuse!(new Error('Task update refused')))
  expect(allAlerts()).toContain('Task update refused')
  // Seen, then the host switches away and back: the editor and its draft
  // are gone, and so is the message about them.
  await rerender({ ...first, taskId: 'ticket-other', taskTitle: 'Other task' })
  await rerender(first)
  expect(allAlerts()).not.toContain('Task update refused')
  // A save still pending at the switch, refused after it: kept for the return.
  await click('Edit')
  await changeStatus()
  await click('Save')
  await rerender({ ...first, taskId: 'ticket-other', taskTitle: 'Other task' })
  await act(async () => refuse!(new Error('Late refusal')))
  expect(allAlerts()).not.toContain('Late refusal')
  await rerender(first)
  expect(allAlerts()).toContain('Late refusal')
})

test("a meeting form's prompt is gone after a task switch and return", async () => {
  const values = {
    ...props(() => {}),
    meetings: [],
    onScheduleMeeting: () => {},
  }
  await mount(values)
  await click('Scheduling')
  await click('Schedule Meeting')
  // The form's own submit, with required details missing: a prompt.
  await click('Schedule Meeting')
  const prompt = allAlerts()
  expect(prompt).toContain('Please enter')
  await rerender(otherTask(values))
  await rerender(values)
  expect(allAlerts()).not.toContain(prompt)
})

// Code review round 21 of goobs-frontend#87: the notes' messages are keyed by
// company or customer, not task, and a task switch did not forget them: a
// refused notes save on one task still showed "Please retry" on the next task
// of the same company, with no editor open to retry from.
for (const editor of notesEditors) {
  test(`a ${editor.kind}-notes refusal seen before a task switch is gone after it`, async () => {
    const values = editor.withNotes(props(() => {}), async () => {
      throw new Error('Notes refused')
    })
    await mount(values)
    await click('Edit Note')
    typeInto(editor.textarea, 'New note')
    await act(async () => {})
    await click('Save Note')
    expect(allAlerts()).toContain('Notes refused')
    // Another task of the same company and customer.
    await rerender(otherTask(values))
    expect(allAlerts()).not.toContain('Notes refused')
  })
}

// Code review round 23 of goobs-frontend#87: the saved resolution showed only
// when its write-up or reason was set, so one with only a prevention or a
// recurring answer showed as none ("+ Add Resolution") and its answer hid.
test('a saved resolution with only a prevention answer is shown', async () => {
  await mount({ ...props(() => {}), resolutionPrevention: 'docs' })
  await click('Resolution')
  expect(host!.textContent).toContain('Better Documentation')
  expect(hasButton('Edit Resolution')).toBe(true)
})

// Code review round 23 of goobs-frontend#87: a comment post or edit refused
// after the user switched tasks was dropped, and the switch had reset the
// draft: back on the task there was no comment, no message and no draft. The
// refusal is kept for its task and restored on return, with the text (in its
// own section: an internal note never comes back as a public reply).
test('a comment refused after a task switch comes back with its text and message', async () => {
  let refuse: ((error: Error) => void) | undefined
  const values: InlineShowTaskProps = {
    ...props(() => {}),
    onComment: () =>
      new Promise<void>((_resolve, reject) => {
        refuse = reject
      }),
  }
  await mount(values)
  await click('Comments')
  await click('Internal Comments (0)')
  typeInto('textarea[placeholder^="Add a"]', 'Internal note on the first task')
  await act(async () => {})
  await click('Add Internal Note')
  await rerender(otherTask(values))
  await click('External Comments (0)')
  await act(async () => refuse!(new Error('Comment refused')))
  expect(allAlerts()).not.toContain('Comment refused')
  await rerender(values)
  expect(allAlerts()).toContain('Comment refused')
  expect(
    host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value
  ).toBe('Internal note on the first task')
  // Back in its own section.
  expect(button('Internal Comments (0)').getAttribute('aria-pressed')).toBe('true')
})

test('a comment edit refused after a task switch comes back open with its text and message', async () => {
  let refuse: ((error: Error) => void) | undefined
  const reply = {
    _id: 'comment-1',
    text: 'Original reply',
    createdAt: new Date('2026-10-25T12:00:00Z'),
    createdBy: 'Staff User',
    editHistory: [],
  }
  const values: InlineShowTaskProps = {
    ...props(() => {}),
    comments: [reply],
    onEditComment: () =>
      new Promise<void>((_resolve, reject) => {
        refuse = reject
      }),
  }
  await mount(values)
  await click('Comments')
  await act(async () => lastButton('Edit').click())
  typeInto('textarea[aria-label="Edit comment"]', 'Edited reply')
  await act(async () => {})
  await click('Save')
  await rerender({ ...otherTask(values), comments: [] })
  await act(async () => refuse!(new Error('Edit refused')))
  await rerender(values)
  expect(allAlerts()).toContain('Edit refused')
  expect(
    host!.querySelector<HTMLTextAreaElement>('textarea[aria-label="Edit comment"]')?.value
  ).toBe('Edited reply')
})

// Code review round 23 of goobs-frontend#87 (pre-existing): Assigned To held
// the member's NAME, so with two members of the same name, picking the second
// set the same name: no change, nothing written, no message. It holds the
// member's id now (the stored `teamMemberId`, else the label's first member,
// as the queue and region do) and the write carries `teamMemberId` with the
// name.
test('picking the second of two same-named members writes that member', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    teamMemberOptions: [
      { _id: 'emp-1', firstName: 'Sam', lastName: 'Lee' },
      { _id: 'emp-2', firstName: 'Sam', lastName: 'Lee' },
    ],
    teamMemberAssigned: 'Sam Lee',
    teamMemberId: 'emp-1',
  })
  await click('Edit')
  await clickElement(editControl('Assigned To'))
  const sams = Array.from(
    document.querySelectorAll<HTMLElement>('[role="option"]')
  ).filter(node => node.textContent?.trim() === 'Sam Lee')
  expect(sams).toHaveLength(2)
  await clickElement(sams[1] ?? null)
  await click('Save')
  expect(calls).toEqual([{ teamMember: 'Sam Lee', teamMemberId: 'emp-2' }])
})

// ---------------------------------------------------------------------------
// Code review round 24 of goobs-frontend#87.
// ---------------------------------------------------------------------------
const alex = { _id: 'emp-1', firstName: 'Alex', lastName: 'Kim' }
const sam = { _id: 'emp-2', firstName: 'Sam', lastName: 'Lee' }

test('a re-sent assignment whose member left the list sends no stale name', async () => {
  const calls: Record<string, unknown>[] = []
  const values: InlineShowTaskProps = {
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    teamMemberOptions: [alex, sam],
    teamMemberAssigned: 'Alex Kim',
    teamMemberId: 'emp-1',
    regionOptions: [{ _id: 'region-west', regionName: 'West' }],
  }
  await mount(values)
  await click('Edit')
  await choose('Assigned To', 'Sam Lee')
  await click('Save')
  expect(calls).toEqual([{ teamMember: 'Sam Lee', teamMemberId: 'emp-2' }])
  // Sam left the list; the host has not refreshed the assignment.
  await rerender({ ...values, teamMemberOptions: [alex] })
  await click('Edit')
  await choose('Region', 'West')
  await click('Save')
  // The own write is re-sent by id; "Alex Kim" would undo it for a host
  // that stores names.
  expect(calls[1]).toEqual({ regionId: 'region-west', teamMemberId: 'emp-2' })
})

test('a stored member missing from the list is offered under the host name', async () => {
  await mount({
    ...props(() => {}),
    teamMemberOptions: [alex],
    teamMemberAssigned: 'Former Owner',
    teamMemberId: 'emp-9',
  })
  await click('Edit')
  expect(await heldId('Assigned To')).toBe('emp-9')
  expect(editControl('Assigned To').textContent).toContain('Former Owner')
})

test('a comment edit refused while another comment is open still says so', async () => {
  let refuse: ((error: Error) => void) | undefined
  const reply = (id: string) => ({
    _id: id,
    text: `Reply ${id}`,
    createdAt: new Date('2026-10-25T12:00:00Z'),
    createdBy: 'Staff User',
    editHistory: [],
  })
  const values: InlineShowTaskProps = {
    ...props(() => {}),
    comments: [reply('comment-1'), reply('comment-2')],
    onEditComment: (commentId: string) =>
      commentId === 'comment-1'
        ? new Promise<void>((_resolve, reject) => {
            refuse = reject
          })
        : Promise.resolve(),
  }
  /** The Edit button of the comment that reads `text`. */
  const editOf = (text: string) => {
    let node = Array.from(host!.querySelectorAll('*')).find(
      element => element.childElementCount === 0 && element.textContent === text
    )?.parentElement
    while (node) {
      const edit = Array.from(node.querySelectorAll('button')).find(
        candidate => candidate.textContent?.trim() === 'Edit'
      )
      if (edit) return edit
      node = node.parentElement
    }
    throw new Error('no Edit button for ' + text)
  }
  await mount(values)
  await click('Comments')
  await act(async () => editOf('Reply comment-1').click())
  typeInto('textarea[aria-label="Edit comment"]', 'Edited reply')
  await act(async () => {})
  await click('Save')
  await rerender({ ...otherTask(values), comments: [] })
  await rerender(values)
  // Back on the task, another comment's editor is open when the refusal lands.
  await act(async () => editOf('Reply comment-2').click())
  expect(
    host!.querySelector<HTMLTextAreaElement>('textarea[aria-label="Edit comment"]')?.value
  ).toBe('Reply comment-2')
  await act(async () => refuse!(new Error('Edit refused')))
  expect(allAlerts()).toContain('Edit refused')
})

// Code review round 27 of goobs-frontend#87: a host that names a member
// `${firstName} ${lastName}` sends "Sam " for a member with no last name,
// and memberName builds "Sam": the label matched no member, so Edit opened
// with Assigned To empty while the sidebar named Sam. Names compare with
// their spacing normalized.
test('a host label with stray spacing still names its member', async () => {
  await mount({
    ...props(() => {}),
    teamMemberOptions: [{ _id: 'emp-3', firstName: 'Sam' }],
    teamMemberAssigned: 'Sam ',
  })
  await click('Edit')
  expect(await heldId('Assigned To')).toBe('emp-3')
})

// The post-commit review of the fix above: its regex had lost a backslash
// (/s+/g matched the letter s), so "Jess Ross" was shown, matched and written
// as "Je  Ro ". A name with lowercase s and inner double spacing pins it.
test('member names keep their letters and normalize only their spacing', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    teamMemberOptions: [
      { _id: 'emp-4', firstName: 'Jess', lastName: 'Ross' },
      { _id: 'emp-5', firstName: 'Chris', lastName: 'Moss' },
    ],
    teamMemberAssigned: 'Jess  Ross ',
  })
  await click('Edit')
  expect(await heldId('Assigned To')).toBe('emp-4')
  await choose('Assigned To', 'Chris Moss')
  await click('Save')
  expect(calls).toEqual([{ teamMember: 'Chris Moss', teamMemberId: 'emp-5' }])
})

// Code review round 28 of goobs-frontend#87: a host that passes labels but
// no ids gets its field values from the catalog, so a catalog that loaded
// while a save was pending changed the field's value ('' to the label's id)
// and counted as someone else's change: the save's commit became a no-op
// and the sidebar went back to the host's old label. A value resolved anew
// from the same host label is the catalog catching up, not a new value.
test('a catalog that loads while a save is pending never undoes the saved queue', async () => {
  let finishEdit: (() => void) | undefined
  const values: InlineShowTaskProps = {
    ...props(
      () =>
        new Promise<void>(resolve => {
          finishEdit = resolve
        })
    ),
    schedulingQueue: 'Tier 1',
    schedulingQueueOptions: [{ _id: 'q2', queueName: 'Tier 2' }],
  }
  await mount(values)
  await click('Edit')
  await choose('Queue', 'Tier 2')
  await click('Save')
  // The rest of the catalog arrives; the host has not refreshed its label.
  await rerender({
    ...values,
    schedulingQueueOptions: [
      { _id: 'q1', queueName: 'Tier 1' },
      { _id: 'q2', queueName: 'Tier 2' },
    ],
  })
  await act(async () => finishEdit!())
  expect(sidebarValue('Queue')).toBe('Tier 2')
})

// ---------------------------------------------------------------------------
// Code review round 29 of goobs-frontend#87. A meeting write's completion
// reset the form and went to the list whatever the user had open by then: a
// form cancelled and reopened while the write was pending lost what it held,
// and an accepted booking threw away another booking's reschedule. Each
// completion belongs to the scheduling view it started from.
// ---------------------------------------------------------------------------
async function setInput(selector: string, value: string) {
  const input = host!.querySelector<HTMLInputElement>(selector)
  if (!input) throw new Error('Expected input: ' + selector)
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )!.set!
  await act(async () => {
    setValue.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
async function submitMeeting() {
  await setInput('#meeting-title', 'First meeting')
  await setInput('#meeting-attendee-name', 'Pat Attendee')
  await setInput('#meeting-attendee-email', 'pat@example.com')
  await setInput('input[type="date"]', '2026-10-27')
  await setInput('input[type="time"]', '09:00')
  await act(async () => lastButton('Schedule Meeting').click())
}

test('a late meeting write never closes a form reopened since', async () => {
  let finish: (() => void) | undefined
  await mount({
    ...props(() => {}),
    meetings: [],
    onScheduleMeeting: () => new Promise<void>(resolve => (finish = resolve)),
  })
  await click('Scheduling')
  await click('Schedule Meeting')
  await submitMeeting()
  expect(finish).toBeDefined()
  // The header Cancel (the bottom one is disabled), then a second form.
  await click('Cancel')
  await click('Schedule Meeting')
  expect(host!.querySelector('#meeting-title')).not.toBeNull()
  await act(async () => finish!())
  expect(host!.querySelector('#meeting-title')).not.toBeNull()
})

test('the meeting form is read-only while its write is pending, and closes when it lands', async () => {
  let finish: (() => void) | undefined
  await mount({
    ...props(() => {}),
    meetings: [],
    onScheduleMeeting: () => new Promise<void>(resolve => (finish = resolve)),
  })
  await click('Scheduling')
  await click('Schedule Meeting')
  await submitMeeting()
  const controls = Array.from(
    host!.querySelectorAll<HTMLInputElement>(
      '#meeting-title, input[name="meetingType"], #meeting-attendee-name, #meeting-attendee-email, input[type="date"], input[type="time"], #meeting-notes'
    )
  )
  expect(controls.length).toBe(9)
  expect(controls.filter(control => !control.disabled).map(control => control.id || control.name)).toEqual([])
  await act(async () => finish!())
  expect(host!.querySelector('#meeting-title')).toBeNull()
})

test("a late booking answer never leaves another booking's reschedule", async () => {
  let finish: (() => void) | undefined
  await mount({
    ...props(() => {}),
    meetings: [bookingRequest, { ...bookingRequest, _id: 'meeting-2' }],
    onConfirmMeeting: () => new Promise<void>(resolve => (finish = resolve)),
    onRescheduleMeeting: () => {},
  })
  await click('Scheduling')
  await click('Accept')
  await act(async () => lastButton('New Time').click())
  expect(host!.textContent).toContain('Reschedule Meeting')
  await act(async () => finish!())
  expect(host!.textContent).toContain('Reschedule Meeting')
})

test('a late booking answer never leaves the view of a task the user came back to', async () => {
  let finish: (() => void) | undefined
  const values: InlineShowTaskProps = {
    ...props(() => {}),
    meetings: [bookingRequest, { ...bookingRequest, _id: 'meeting-2' }],
    onConfirmMeeting: () => new Promise<void>(resolve => (finish = resolve)),
    onRescheduleMeeting: () => {},
  }
  await mount(values)
  await click('Scheduling')
  await click('Accept')
  await rerender(otherTask(values))
  await rerender(values)
  await click('Scheduling')
  await act(async () => lastButton('New Time').click())
  await act(async () => finish!())
  expect(host!.textContent).toContain('Reschedule Meeting')
})

// The sidebar's Edit refused to open while a write was pending; the notes and
// resolution Edit buttons did not, and the late write then closed the editor
// reopened after a switch away and back.
for (const editor of notesEditors) {
  test(`the ${editor.kind}-notes editor cannot be reopened while its save is pending`, async () => {
    let finish: (() => void) | undefined
    const values = editor.withNotes(
      props(() => {}),
      () => new Promise<void>(resolve => (finish = resolve))
    )
    await mount(values)
    await click('Edit Note')
    typeInto(editor.textarea, 'New note')
    await act(async () => {})
    await click('Save Note')
    await rerender(otherTask(values))
    await rerender(values)
    expect(button('Edit Note').disabled).toBe(true)
    await act(async () => finish!())
    expect(button('Edit Note').disabled).toBe(false)
  })
}

test('the resolution editor cannot be reopened while its save is pending', async () => {
  let finish: (() => void) | undefined
  const values: InlineShowTaskProps = {
    ...props(() => new Promise<void>(resolve => (finish = resolve))),
    resolutionWriteup: 'Saved write-up',
  }
  await mount(values)
  await click('Resolution')
  await click('Edit Resolution')
  typeInto('textarea', 'New write-up')
  await act(async () => {})
  await click('Save Resolution')
  expect(finish).toBeDefined()
  await rerender(otherTask(values))
  await rerender(values)
  await click('Resolution')
  expect(button('Edit Resolution').disabled).toBe(true)
  await act(async () => finish!())
  expect(button('Edit Resolution').disabled).toBe(false)
})

test("a late decline never leaves another booking's reschedule", async () => {
  let finish: (() => void) | undefined
  await mount({
    ...props(() => {}),
    meetings: [bookingRequest, { ...bookingRequest, _id: 'meeting-2' }],
    onCancelMeeting: () => new Promise<void>(resolve => (finish = resolve)),
    onRescheduleMeeting: () => {},
  })
  await click('Scheduling')
  await click('Decline')
  await act(async () => lastButton('New Time').click())
  await act(async () => finish!())
  expect(host!.textContent).toContain('Reschedule Meeting')
})

test("a late reschedule never leaves another booking's reschedule", async () => {
  let finish: (() => void) | undefined
  await mount({
    ...props(() => {}),
    meetings: [bookingRequest, { ...bookingRequest, _id: 'meeting-2' }],
    onRescheduleMeeting: () => new Promise<void>(resolve => (finish = resolve)),
  })
  await click('Scheduling')
  await click('New Time')
  await setInput('input[type="date"]', '2026-10-28')
  await setInput('input[type="time"]', '10:00')
  await click('Confirm Reschedule')
  expect(finish).toBeDefined()
  // Read-only while pending, like the schedule form.
  expect(
    Array.from(
      host!.querySelectorAll<HTMLInputElement>('input[type="date"], input[type="time"]')
    ).map(input => input.disabled)
  ).toEqual([true, true])
  await click('Cancel')
  await click('Back to List')
  await act(async () => lastButton('New Time').click())
  await act(async () => finish!())
  expect(host!.textContent).toContain('Reschedule Meeting')
})

// ---------------------------------------------------------------------------
// Code review round 30 of goobs-frontend#87.
// ---------------------------------------------------------------------------
/** Pick the option with this id from the edit control `label`. */
async function chooseId(label: string, optionId: string) {
  await clickElement(editControl(label))
  await clickElement(
    document.querySelector(`[role="option"][data-option-id="${optionId}"]`)
  )
}

// A label-only host's label resolved to the FIRST row it names: with two
// members named Sam Lee the editor held emp-1 for a task on emp-2, so picking
// emp-1 was taken for no change and Save wrote nothing. A label counts only
// when exactly one row has it (as storedTaskStatusPair and the topics do).
test('a label that names two members holds neither, so either can be picked', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    teamMemberOptions: [
      { _id: 'emp-1', firstName: 'Sam', lastName: 'Lee' },
      { _id: 'emp-2', firstName: 'Sam', lastName: 'Lee' },
    ],
    teamMemberAssigned: 'Sam Lee',
  })
  await click('Edit')
  expect(await heldId('Assigned To')).not.toBe('emp-1')
  expect(editControl('Assigned To').textContent).toContain('Sam Lee')
  await chooseId('Assigned To', 'emp-1')
  await click('Save')
  expect(calls).toEqual([{ teamMember: 'Sam Lee', teamMemberId: 'emp-1' }])
})

test('a label that names two queues holds neither, so either can be picked', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    schedulingQueue: 'Support',
    schedulingQueueOptions: [
      { _id: 'q1', queueName: 'Support' },
      { _id: 'q2', queueName: 'Support' },
    ],
  })
  await click('Edit')
  expect(await heldId('Queue')).not.toBe('q1')
  await chooseId('Queue', 'q1')
  await click('Save')
  expect(calls).toEqual([{ schedulingQueueId: 'q1' }])
})

// A label that names NO row (a member since removed) left the editor on the
// blank option, so "unassign" was the held option and its pick was dropped.
// The host's value is offered under its label, so clearing it is a change.
test('a label that names no member is shown, and can be cleared', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    teamMemberOptions: [alex],
    teamMemberAssigned: 'Former Owner',
  })
  await click('Edit')
  expect(editControl('Assigned To').textContent).toContain('Former Owner')
  await chooseId('Assigned To', '')
  await click('Save')
  expect(calls).toEqual([{ teamMember: '', teamMemberId: '' }])
})

// Pre-existing: the External and Internal sections shared one draft, so text
// typed as an internal note sat in the public composer after switching
// sections, and a refused internal note landed there too: one Send posted it
// to the customer. Each section keeps its own draft.
test('an internal draft never appears in the public composer', async () => {
  await mount(props(() => {}))
  await click('Comments')
  await click('Internal Comments (0)')
  typeInto('textarea[placeholder^="Add a"]', 'Internal only')
  await act(async () => {})
  await click('External Comments (0)')
  expect(host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value).toBe('')
  await click('Internal Comments (0)')
  expect(host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value).toBe('Internal only')
})

test('an internal note refused after a switch to External stays internal', async () => {
  let refuse: ((error: Error) => void) | undefined
  await mount({
    ...props(() => {}),
    onComment: () =>
      new Promise<void>((_resolve, reject) => {
        refuse = reject
      }),
  })
  await click('Comments')
  await click('Internal Comments (0)')
  typeInto('textarea[placeholder^="Add a"]', 'Internal only')
  await act(async () => {})
  await click('Add Internal Note')
  await click('External Comments (0)')
  await act(async () => refuse!(new Error('Note refused')))
  // Shown under External, the message names the section it was for.
  expect(allAlerts()).toContain('Your internal note was not saved: Note refused')
  expect(host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value).toBe('')
  await click('Internal Comments (0)')
  expect(host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value).toBe('Internal only')
})

// Each section's draft tracks its own typing: a note typed on while it posts
// keeps the new text, and a posted note clears though the other section's
// draft changed meanwhile (a shared count left the posted note in the box,
// where one more click posted it again).
test('an internal note typed on while it posts keeps the new text', async () => {
  let accept: (() => void) | undefined
  await mount({
    ...props(() => {}),
    onComment: () =>
      new Promise<void>(resolve => {
        accept = resolve
      }),
  })
  await click('Comments')
  await click('Internal Comments (0)')
  typeInto('textarea[placeholder^="Add a"]', 'First')
  await act(async () => {})
  await click('Add Internal Note')
  typeInto('textarea[placeholder^="Add a"]', 'First and more')
  await act(async () => accept!())
  expect(host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value).toBe('First and more')
})

test('a posted internal note clears though the public draft changed meanwhile', async () => {
  let accept: (() => void) | undefined
  await mount({
    ...props(() => {}),
    onComment: () =>
      new Promise<void>(resolve => {
        accept = resolve
      }),
  })
  await click('Comments')
  await click('Internal Comments (0)')
  typeInto('textarea[placeholder^="Add a"]', 'Posted note')
  await act(async () => {})
  await click('Add Internal Note')
  await click('External Comments (0)')
  typeInto('textarea[placeholder^="Add a"]', 'Public draft')
  await act(async () => accept!())
  expect(host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value).toBe('Public draft')
  await click('Internal Comments (0)')
  expect(host!.querySelector<HTMLTextAreaElement>('textarea[placeholder^="Add a"]')?.value).toBe('')
})

// Code review round 32 of goobs-frontend#87: a label-only host names a pick
// between two same-named rows by that same label before and after the write,
// so it could never show the write. The form kept it as its own pending write
// and re-sent it with every later Save, undoing a change made elsewhere that
// the label cannot show either. The label is all such a host can show: a
// write it names counts as shown, and a later Save leaves the field out.
test('a saved pick between same-named queues is not re-sent by a later Save', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    schedulingQueue: 'Support',
    schedulingQueueOptions: [
      { _id: 'q1', queueName: 'Support' },
      { _id: 'q2', queueName: 'Support' },
    ],
  })
  await click('Edit')
  await chooseId('Queue', 'q2')
  await click('Save')
  await click('Edit')
  await changeStatus()
  await click('Save')
  expect(calls[0]).toEqual({ schedulingQueueId: 'q2' })
  expect(calls[1]).toBeDefined()
  expect(Object.keys(calls[1]!)).not.toContain('schedulingQueueId')
})

test('a saved pick between same-named members is not re-sent by a later Save', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    teamMemberOptions: [
      { _id: 'emp-1', firstName: 'Sam', lastName: 'Lee' },
      { _id: 'emp-2', firstName: 'Sam', lastName: 'Lee' },
    ],
    // Spaced as a host that joins the parts may send it.
    teamMemberAssigned: 'Sam  Lee ',
  })
  await click('Edit')
  await chooseId('Assigned To', 'emp-2')
  await click('Save')
  await click('Edit')
  await changeStatus()
  await click('Save')
  expect(calls[0]).toEqual({ teamMember: 'Sam Lee', teamMemberId: 'emp-2' })
  expect(calls[1]).toBeDefined()
  expect(Object.keys(calls[1]!)).not.toContain('teamMemberId')
  expect(Object.keys(calls[1]!)).not.toContain('teamMember')
})

// The host catching up on a write by its label is the host catching up, not
// someone else's change: a later write of the field that lands after that
// refresh still shows as saved (it was dropped as older than the host's
// value, and the sidebar showed the host's previous label).
test('a host that shows a write by its shared label has caught up on it', async () => {
  const calls: Record<string, unknown>[] = []
  let finish: (() => void) | undefined
  const base: InlineShowTaskProps = {
    ...props(value => {
      calls.push(value as Record<string, unknown>)
      return calls.length === 1
        ? undefined
        : new Promise<void>(resolve => (finish = resolve))
    }),
    schedulingQueue: 'Billing',
    schedulingQueueOptions: [
      { _id: 'q1', queueName: 'Support' },
      { _id: 'q2', queueName: 'Support' },
      { _id: 'b1', queueName: 'Billing' },
    ],
  }
  await mount(base)
  await click('Edit')
  await chooseId('Queue', 'q2')
  await click('Save')
  await click('Edit')
  await chooseId('Queue', 'b1')
  await click('Save')
  // The host shows the first write, by the label both Support queues share,
  // while the second is pending; then the second lands.
  await rerender({ ...base, schedulingQueue: 'Support' })
  await act(async () => finish!())
  expect(calls).toEqual([{ schedulingQueueId: 'q2' }, { schedulingQueueId: 'b1' }])
  expect(sidebarValue('Queue')).toBe('Billing')
})

// After a pick between same-named queues is saved, the label still cannot say
// which one the task is on (someone may have moved it to the other since): the
// editor holds the label, so picking that queue again is a change, never
// dropped as "already held".
test('a saved pick between same-named queues can be picked again', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    schedulingQueue: 'Support',
    schedulingQueueOptions: [
      { _id: 'q1', queueName: 'Support' },
      { _id: 'q2', queueName: 'Support' },
    ],
  })
  await click('Edit')
  await chooseId('Queue', 'q2')
  await click('Save')
  await click('Edit')
  await chooseId('Queue', 'q2')
  await click('Save')
  expect(calls).toEqual([{ schedulingQueueId: 'q2' }, { schedulingQueueId: 'q2' }])
})

// With an earlier write still waiting for the host, a later pick the host's
// label already shows is kept, but never re-sent as this form's own.
test('a pick the label shows is not re-sent while an earlier write is unshown', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    schedulingQueue: 'Support',
    schedulingQueueOptions: [
      { _id: 'q1', queueName: 'Support' },
      { _id: 'q2', queueName: 'Support' },
      { _id: 'b1', queueName: 'Billing' },
    ],
  })
  await click('Edit')
  await chooseId('Queue', 'b1')
  await click('Save')
  await click('Edit')
  await chooseId('Queue', 'q2')
  await click('Save')
  await click('Edit')
  await changeStatus()
  await click('Save')
  expect(calls[0]).toEqual({ schedulingQueueId: 'b1' })
  expect(calls[1]).toEqual({ schedulingQueueId: 'q2' })
  expect(calls[2]).toBeDefined()
  expect(Object.keys(calls[2]!)).not.toContain('schedulingQueueId')
})

// Code review round 33 of goobs-frontend#87: the status pair is resolved from
// the catalog too, and a side that did not resolve (a deleted status, a label
// that names no row or several, a stale child) held "none": the editor showed
// an empty selection under the sidebar's label, and clearing it was dropped as
// no change. Each side holds the host's label instead, as Queue, Region and
// Assigned To do (round 30), and a host can show a write by that label only
// (round 32).
test('a status the catalog no longer has is shown, and can be cleared', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    status: 'Archived',
    subStatus: '',
    statusId: 'status-deleted',
    substatusId: '',
  })
  await click('Edit')
  expect(editControl('Status').textContent).toContain('Archived')
  await chooseId('Status', '')
  await click('Save')
  expect(calls).toEqual([{ statusId: '', substatusId: '' }])
})

test('a stale sub-status is shown under its parent, and can be cleared', async () => {
  const calls: Record<string, unknown>[] = []
  await mount({
    ...props(value => {
      calls.push(value as Record<string, unknown>)
    }),
    status: 'Closed',
    subStatus: 'Gone',
    statusId: 'closed',
    substatusId: 'child-deleted',
  })
  await click('Edit')
  expect(editControl('Substatus').textContent).toContain('Gone')
  await chooseId('Substatus', '')
  await click('Save')
  expect(calls).toEqual([{ statusId: 'closed', substatusId: '' }])
})

test('a status label that names two statuses holds neither, and a saved pick is not re-sent', async () => {
  const calls: Record<string, unknown>[] = []
  const {
    statusId: _statusId,
    substatusId: _substatusId,
    ...labelOnly
  } = props(value => {
    calls.push(value as Record<string, unknown>)
  })
  await mount({
    ...labelOnly,
    status: 'Open',
    subStatus: '',
    statusOptions: [
      { _id: 'open-a', status: 'Open' },
      { _id: 'open-b', status: 'Open' },
    ],
    subStatusOptions: [],
    schedulingQueueOptions: [{ _id: 'q1', queueName: 'Support' }],
  })
  await click('Edit')
  expect(await heldId('Status')).not.toBe('open-a')
  expect(editControl('Status').textContent).toContain('Open')
  await chooseId('Status', 'open-a')
  await click('Save')
  await click('Edit')
  await chooseId('Queue', 'q1')
  await click('Save')
  expect(calls[0]).toEqual({ statusId: 'open-a', substatusId: '' })
  expect(calls[1]).toEqual({ schedulingQueueId: 'q1' })
})

// A sub-status cannot be changed under a parent that is only a label: the
// write would name no parent. Picking a real parent first is the way.
test('the sub-status is read-only while the parent is only a label', async () => {
  const {
    statusId: _statusId,
    substatusId: _substatusId,
    ...labelOnly
  } = props(() => {})
  await mount({ ...labelOnly, status: 'Archived', subStatus: 'Waiting' })
  await click('Edit')
  expect(editControl('Substatus').textContent).toContain('Waiting')
  expect(isReadOnly(editControl('Substatus'))).toBe(true)
})

// The held child belongs to its stored parent: under a newly picked parent it
// is not offered, so it can never be written beside another parent.
test('a stale sub-status is not offered under another parent', async () => {
  await mount({
    ...props(() => {}),
    status: 'Closed',
    subStatus: 'Gone',
    statusId: 'closed',
    substatusId: 'child-deleted',
  })
  await click('Edit')
  await choose('Status', 'Open')
  await clickElement(editControl('Substatus'))
  const offered = Array.from(document.querySelectorAll('[role="option"]')).map(
    node => node.textContent?.trim()
  )
  await clickElement(editControl('Substatus'))
  expect(offered).not.toContain('Gone')
  expect(offered).toContain('Ready')
})

// Title and description are task fields like the rest (ThothOS #5174).
const detailText = (label: 'Title' | 'Description') => {
  const field = Array.from(host!.querySelectorAll('label'))
    .find(node => node.textContent?.startsWith(label))
    ?.getAttribute('for')
  if (!field) throw new Error('Expected a field labelled ' + label)
  return `[id="${field}"]`
}
async function retype(label: 'Title' | 'Description', text: string) {
  typeInto(detailText(label), text)
  await act(async () => {})
}

test('staff edit the title and description; only those are written, trimmed, and shown', async () => {
  const calls: unknown[] = []
  const history: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    onCaseUpdate: (_taskId: string, update: unknown) => {
      history.push(update)
    },
  })
  await click('Edit')
  await retype('Title', '  Printer offline ')
  await retype('Description', 'It stopped at noon.\nThe light is red.')
  await click('Save')
  expect(calls).toEqual([
    {
      title: 'Printer offline',
      description: 'It stopped at noon.\nThe light is red.',
      replacesText: {
        title: 'Closed task',
        description: 'Retained description',
      },
    },
  ])
  // Shown at once, before the host has refreshed its props.
  expect(host!.textContent).toContain('Printer offline')
  expect(host!.textContent).not.toContain('Retained description')
  expect(history).toEqual([
    {
      updateType: 'field_update',
      description: 'Changed title from "Closed task" to "Printer offline"',
      fieldChanged: 'title',
      oldValue: 'Closed task',
      newValue: 'Printer offline',
    },
    {
      updateType: 'field_update',
      description: 'Updated the description',
      fieldChanged: 'description',
      oldValue: 'Retained description',
      newValue: 'It stopped at noon.\nThe light is red.',
    },
  ])
})

test('a blank title or description is refused and the draft is kept', async () => {
  const calls: unknown[] = []
  await mount(
    props(value => {
      calls.push(value)
    })
  )
  await click('Edit')
  await retype('Title', '   ')
  await click('Save')
  expect(alertText()).toContain('A task needs a title.')
  // The refused field itself says so, and stops once it is typed in.
  const invalid = () =>
    host!.querySelectorAll(':is(input, textarea)[aria-invalid="true"]').length
  expect(invalid()).toBe(1)
  await retype('Title', 'Closed task ')
  expect(invalid()).toBe(0)
  await retype('Description', '')
  await click('Save')
  expect(invalid()).toBe(1)
  expect(alertText()).toContain('A task needs a description.')
  expect(calls).toEqual([])
  // Spaces alone are no change: with the description back, nothing is written.
  await retype('Description', 'Retained description')
  await click('Save')
  expect(calls).toEqual([])
  expect(button('Edit')).toBeTruthy()
})

test('Cancel drops an edited title', async () => {
  await mount(props(() => {}))
  await click('Edit')
  await retype('Title', 'Something else')
  await click('Cancel')
  expect(host!.textContent).toContain('Closed task')
  expect(host!.textContent).not.toContain('Something else')
})

test('a customer with write access edits the title and description, and nothing else', async () => {
  const calls: unknown[] = []
  await mount({
    ...props(value => {
      calls.push(value)
    }),
    variant: 'customer',
  })
  // Their editors are in the Details tab, wherever Edit is pressed from.
  await click('Comments')
  await click('Edit')
  expect(() => editControl('Status')).toThrow()
  await retype('Description', 'It stopped again.')
  await click('Save')
  expect(calls).toEqual([
    {
      description: 'It stopped again.',
      replacesText: { description: 'Retained description' },
    },
  ])
})

test('a Save names the words its text was typed over, also after a refused one', async () => {
  const calls: unknown[] = []
  const at = (description: string) => ({
    ...props(value => {
      calls.push(value)
      throw new Error('Someone else changed this task.')
    }),
    description,
  })
  await mount(at('Retained description'))
  await click('Edit')
  await retype('Description', 'Mine')
  await click('Save')
  // The host refreshes with the other person's words; the draft stays.
  await rerender(at('Theirs'))
  await click('Save')
  const sent = {
    description: 'Mine',
    replacesText: { description: 'Retained description' },
  }
  expect(calls).toEqual([sent, sent])
})

test('text typed and put back is no change, whatever a refresh brings', async () => {
  const calls: unknown[] = []
  const at = (description: string) => ({
    ...props(value => {
      calls.push(value)
    }),
    description,
  })
  await mount(at('Retained description'))
  await click('Edit')
  await retype('Description', 'Mine')
  await retype('Description', 'Retained description')
  await rerender(at('Theirs'))
  await click('Save')
  expect(calls).toEqual([])
  // Put back only after the refresh.
  await rerender(at('Retained description'))
  await click('Edit')
  await retype('Description', 'Mine')
  await rerender(at('Theirs'))
  await retype('Description', 'Retained description')
  await click('Save')
  expect(calls).toEqual([])
})

test('a customer who may only read gets no Edit', async () => {
  await mount({ ...props(() => {}), variant: 'customer', taskAccess: 'read' })
  expect(hasButton('Edit')).toBe(false)
})
