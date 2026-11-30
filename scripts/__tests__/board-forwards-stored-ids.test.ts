/**
 * ProjectBoard opens a task in the real InlineShowTask and must forward the
 * task's stored ids, not only its labels: two catalog rows can share a name
 * (code review round 2 of goobs-frontend#87). The ids show in what the
 * editor holds, and in what a change writes (a Save leaves an untouched field
 * out since round 12).
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: ProjectBoard } =
  await import('../../src/components/ProjectBoard')
import type { Task } from '../../src/components/ProjectBoard/types'

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

const task: Task = {
  _id: 'task-duplicates',
  companyId: 'company-1',
  title: 'Duplicate names task',
  description: 'Two catalog rows share each name.',
  severityId: '',
  // Two statuses are both named 'Open', each with a 'Ready' child: only the
  // forwarded ids say which pair the task has.
  statusId: 'open-2',
  substatusId: 'open-2-ready',
  schedulingQueueId: 'queue-2',
  topicIds: ['topic-2'],
  commentIds: [],
  employeeIds: [],
  articleIds: ['kb-2'],
  customerId: '',
  createdAt: new Date('2026-10-25T12:00:00Z'),
  closedAt: new Date('2026-10-25T12:00:00Z'),
  updatedAt: new Date('2026-10-25T12:00:00Z'),
  createdBy: 'Staff User',
  editHistory: [],
  caseUpdates: [],
  comments: [],
  customerAssigned: '',
  severity: 'Normal',
  schedulingQueue: 'Support',
  regionId: 'region-2',
  // Two members are both named Sam Lee (code review round 23).
  teamMemberId: 'emp-2',
  region: 'East',
  resolutionReason: 'Hardware failure',
  resolutionWriteup: 'Replaced the igniter',
  status: 'Open',
  subStatus: 'Ready',
  topicLabels: ['Billing'],
  kbArticles: ['Reset password'],
  teamMember: '',
  nextActionDate: '',
  productOrService: 'service',
  productServiceName: '',
  productId: '',
  serviceId: '',
}

async function press(element: Element | null | undefined) {
  if (!element) throw new Error('Expected element to click')
  await act(async () => (element as HTMLElement).click())
}
const buttonNamed = (label: string) =>
  Array.from(host!.querySelectorAll('button')).find(
    node => node.textContent?.trim() === label
  )
const control = (label: string) =>
  host!.querySelector(`[role="combobox"][aria-label="${label}"]`)
/** The id the edit control `label` holds: its selected option's id. */
async function heldId(label: string): Promise<string | null> {
  await press(control(label))
  const selected = document.querySelector(
    '[role="option"][aria-selected="true"]'
  )
  const id = selected ? selected.getAttribute('data-option-id') : null
  await press(control(label))
  return id
}
async function choose(label: string, option: string) {
  await press(control(label))
  await press(
    Array.from(document.querySelectorAll('[role="option"]')).find(
      node => node.textContent?.trim() === option
    )
  )
}
const sortedIds = (value: unknown) => [...(value as string[])].sort()

test('the board forwards stored ids, so Save keeps the right same-named rows', async () => {
  const calls: Record<string, unknown>[] = []
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () =>
    root!.render(
      createElement(ProjectBoard, {
        variant: 'company',
        boardType: 'status',
        columns: [
          { _id: 'open', title: 'Open', description: '' },
          { _id: 'open-2', title: 'Open', description: '' },
        ],
        tasks: [task],
        rawStatuses: [
          { _id: 'open', status: 'Open' },
          { _id: 'open-2', status: 'Open' },
        ],
        rawSubStatuses: [
          { _id: 'open-ready', statusId: 'open', subStatus: 'Ready' },
          { _id: 'open-2-ready', statusId: 'open-2', subStatus: 'Ready' },
          // Only under the stored parent: a real change that keeps it.
          {
            _id: 'open-2-escalated',
            statusId: 'open-2',
            subStatus: 'Escalated',
          },
        ],
        rawTopics: [
          { _id: 'topic-1', topic: 'Billing' },
          { _id: 'topic-2', topic: 'Billing' },
          { _id: 'topic-3', topic: 'Network' },
        ],
        rawQueues: [
          { _id: 'queue-1', queueName: 'Support' },
          { _id: 'queue-2', queueName: 'Support' },
        ],
        rawArticles: [
          { _id: 'kb-1', articleTitle: 'Reset password' },
          { _id: 'kb-2', articleTitle: 'Reset password' },
          { _id: 'kb-3', articleTitle: 'Rotate keys' },
        ],
        rawEmployees: [
          { _id: 'emp-1', firstName: 'Sam', lastName: 'Lee' },
          { _id: 'emp-2', firstName: 'Sam', lastName: 'Lee' },
        ],
        rawServices: [],
        rawRegions: [
          { _id: 'region-1', regionName: 'East' },
          { _id: 'region-2', regionName: 'East' },
        ],
        rawSeverityLevels: [],
        onEdit: (value: unknown) => {
          calls.push(value as Record<string, unknown>)
        },
        onAdd: () => {},
        onComment: () => {},
        onEditComment: () => {},
        currentUser: { _id: 'staff-1', firstName: 'Staff', lastName: 'User' },
        companyId: 'company-1',
        customerId: '',
        preferDropdown: false,
        styles: { theme: 'light' },
        permissions: { access: 'write' },
        meetings: [],
        currentDate: new Date('2026-10-25T12:00:00Z'),
      })
    )
  )
  await press(
    host.querySelector('[aria-label="Select task: Duplicate names task"]')
  )
  await press(buttonNamed('Manage'))
  await press(buttonNamed('Edit'))
  // The editor holds the stored rows, not the first same-named ones.
  expect(await heldId('Status')).toBe('open-2')
  expect(await heldId('Substatus')).toBe('open-2-ready')
  expect(await heldId('Queue')).toBe('queue-2')
  expect(await heldId('Region')).toBe('region-2')
  expect(await heldId('Assigned To')).toBe('emp-2')
  // A change writes the stored rows it keeps, for the task the board opened.
  await choose('Substatus', 'Escalated')
  await choose('Topics', 'Network')
  await choose('KB Articles', 'Rotate keys')
  await press(buttonNamed('Save'))
  expect(calls[0]).toMatchObject({
    _id: 'task-duplicates',
    statusId: 'open-2',
    substatusId: 'open-2-escalated',
  })
  expect(sortedIds(calls[0]?.topicIds)).toEqual(['topic-2', 'topic-3'])
  expect(sortedIds(calls[0]?.articleIds)).toEqual(['kb-2', 'kb-3'])
  // The saved resolution reaches the Resolution tab.
  await press(buttonNamed('Resolution'))
  expect(host.textContent).toContain('Replaced the igniter')
  expect(host.textContent).toContain('Hardware failure')
})
