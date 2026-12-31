/**
 * The new task form: a refused submit marks each empty required field and goes
 * to the first (ThothOS #1618), and staff can pick who the task is assigned to
 * (ThothOS #5174). Its phone layout is in scripts/test-phone-layout.ts.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { InlineAddTask } =
  await import('../../src/components/ProjectBoard/forms/AddTask/inline')
import type { InlineAddTaskProps } from '../../src/components/ProjectBoard/forms/AddTask/inline'

type NewTask = Parameters<InlineAddTaskProps['onAdd']>[0]

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

async function mount(
  props: Partial<InlineAddTaskProps> = {}
): Promise<NewTask[]> {
  const added: NewTask[] = []
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () =>
    root!.render(
      createElement(InlineAddTask, {
        onAdd: task => {
          added.push(task)
        },
        onCancel: () => {},
        topics: [],
        severityLevels: [
          { _id: 'sev-1', severityLevel: 1, description: 'High' },
        ] as InlineAddTaskProps['severityLevels'],
        statuses: [{ _id: 'open', status: 'Open' }],
        subStatuses: [],
        createdUserId: 'staff-1',
        companyId: 'company-1',
        customerId: '',
        rawServices: [],
        rawRegions: [],
        styles: { theme: 'light' },
        ...props,
      })
    )
  )
  return added
}
/** The labels of the fields marked invalid, in the order they are shown. */
const marked = () =>
  [
    ...host!.querySelectorAll<HTMLElement>(
      ':is(input, textarea, button)[aria-invalid="true"]'
    ),
  ].map(
    control =>
      host!
        .querySelector(`label[for="${control.id}"]`)
        ?.textContent?.replaceAll('*', '')
        .trim() ?? control.getAttribute('aria-label')
  )
const submit = async () =>
  act(async () =>
    host!.querySelector<HTMLButtonElement>('[data-action="create"]')!.click()
  )
async function type(selector: string, value: string) {
  const field = host!.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    selector
  )
  if (!field) throw new Error('Expected ' + selector)
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    'value'
  )!.set!
  await act(async () => {
    setter.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function choose(label: string, option: string) {
  const trigger = host!.querySelector<HTMLElement>(
    `[role="combobox"][aria-label="${label}"]`
  )
  if (!trigger) throw new Error('Expected the picker ' + label)
  await act(async () => trigger.click())
  const found = [
    ...document.querySelectorAll<HTMLElement>('[role="option"]'),
  ].find(node => node.textContent?.trim() === option)
  if (!found) throw new Error(`Expected ${option} under ${label}`)
  await act(async () => found.click())
}

test('a refused submit marks each empty required field and focuses the first', async () => {
  const added = await mount()
  expect(marked()).toEqual([])
  await submit()
  expect(added).toEqual([])
  expect(marked()).toEqual(['Title', 'Description', 'Severity', 'Status'])
  for (const field of ['Title', 'Description', 'Severity', 'Status'])
    expect(host!.textContent).toContain(`${field} is required`)
  expect(host!.textContent).toContain(
    'Please fill in all required fields (Title, Description, Severity, Status)'
  )
  expect(document.activeElement?.tagName).toBe('INPUT')
  // Filled, a field loses its mark at once; the others keep theirs.
  await type('input', 'Printer offline')
  expect(marked()).toEqual(['Description', 'Severity', 'Status'])
  expect(host!.textContent).toContain(
    'Please fill in all required fields (Description, Severity, Status)'
  )
  // The next refusal goes to the first field still empty.
  await submit()
  expect(document.activeElement?.tagName).toBe('TEXTAREA')
})

test('a customer is asked only for what the company requires', async () => {
  await mount({
    viewerRole: 'customer',
    rawServices: [
      { _id: 'svc', serviceName: 'Repair' },
    ] as InlineAddTaskProps['rawServices'],
    requireService: true,
    teamMemberOptions: [{ _id: 'e1', firstName: 'Sam', lastName: 'Lee' }],
  })
  await submit()
  expect(marked()).toEqual(['Title', 'Description', 'Service', 'Severity'])
  expect(host!.querySelector('[aria-label="Assigned To"]')).toBeNull()
})

test('staff assign the new task to a person', async () => {
  const added = await mount({
    teamMemberOptions: [
      { _id: 'e1', firstName: 'Sam', lastName: 'Lee' },
      { _id: 'e2', firstName: 'Ana' },
    ] as InlineAddTaskProps['teamMemberOptions'] & object,
  })
  await type('input', 'Printer offline')
  await type('textarea', 'The light is red.')
  await choose('Severity', 'High')
  await choose('Status', 'Open')
  await choose('Assigned To', 'Ana')
  await submit()
  expect(added).toHaveLength(1)
  expect(added[0]).toMatchObject({
    title: 'Printer offline',
    employeeIds: ['e2'],
    teamMember: 'Ana',
    teamMemberId: 'e2',
  })
})

test('a task nobody is picked for is created unassigned', async () => {
  const added = await mount()
  await type('input', 'Printer offline')
  await type('textarea', 'The light is red.')
  await choose('Severity', 'High')
  await choose('Status', 'Open')
  await submit()
  expect(added[0]).toMatchObject({ employeeIds: [], teamMember: '' })
  expect(added[0]).not.toHaveProperty('teamMemberId')
})

test('a note and images on a new task come as its first internal comment', async () => {
  const added = await mount({
    commentImages: {
      onUpload: file =>
        Promise.resolve({ _id: file.name, src: `/images/${file.name}` }),
    },
  })
  await type('input:not([type="file"])', 'Printer offline')
  await type('textarea', 'The light is red.')
  await choose('Severity', 'High')
  await choose('Status', 'Open')
  const picker = host!.querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(picker, 'files', {
    value: [new File(['x'], 'light.png', { type: 'image/png' })],
  })
  await act(async () => {
    picker.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await submit()
  const [, firstNote] = host!.querySelectorAll('textarea')
  firstNote!.id = 'first-note'
  await type('#first-note', 'Bring a fuse.')
  await submit()
  expect(added[1]?.comments[0]?.text).toBe('[INTERNAL] Bring a fuse.')
  expect(added[0]?.comments).toMatchObject([
    {
      text: '[INTERNAL] Added an image',
      createdBy: 'staff-1',
      images: [{ _id: 'light.png', src: '/images/light.png' }],
    },
  ])
})
