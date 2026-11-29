/**
 * ProjectBoard opens a task in the real InlineShowTask and must forward the
 * task's stored ids, not only its labels: two catalog rows can share a name
 * (code review round 2 of goobs-frontend#87).
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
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
afterAll(async () => GlobalRegistrator.unregister())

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
        ],
        rawTopics: [
          { _id: 'topic-1', topic: 'Billing' },
          { _id: 'topic-2', topic: 'Billing' },
        ],
        rawQueues: [
          { _id: 'queue-1', queueName: 'Support' },
          { _id: 'queue-2', queueName: 'Support' },
        ],
        rawArticles: [
          { _id: 'kb-1', articleTitle: 'Reset password' },
          { _id: 'kb-2', articleTitle: 'Reset password' },
        ],
        rawEmployees: [],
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
  await press(buttonNamed('Save'))
  expect(calls[0]).toMatchObject({
    statusId: 'open-2',
    substatusId: 'open-2-ready',
    articleIds: ['kb-2'],
    topicIds: ['topic-2'],
    schedulingQueueId: 'queue-2',
    regionId: 'region-2',
  })
  // The saved resolution reaches the Resolution tab.
  await press(buttonNamed('Resolution'))
  expect(host.textContent).toContain('Replaced the igniter')
  expect(host.textContent).toContain('Hardware failure')
})
