import React, { useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs'
import ProjectBoard from './index'
import {
  InlineShowTask,
  type InlineShowTaskProps,
} from './forms/ShowTask/inline'
import type { Task } from './types'

const statuses = [
  { _id: 'open', status: 'Open' },
  { _id: 'closed', status: 'Closed' },
]
const children = [
  { _id: 'open-ready', statusId: 'open', subStatus: 'Ready' },
  { _id: 'closed-ready', statusId: 'closed', subStatus: 'Ready' },
  // Only under Closed: picking it is a real change that keeps the parent
  // (re-picking the stored Ready is no change).
  { _id: 'closed-escalated', statusId: 'closed', subStatus: 'Escalated' },
]

/** W-1970 / #1218: real detail/board components with a controlled host promise. */
export function TaskEditIdentityHarness({
  board = false,
}: {
  board?: boolean
}) {
  const [reverse, setReverse] = useState(false)
  const [calls, setCalls] = useState<unknown[]>([])
  const [history, setHistory] = useState<unknown[]>([])
  const pending = useRef<
    Array<{ resolve: () => void; reject: (error: Error) => void }>
  >([])
  const [task, setTask] = useState<Task>({
    _id: 'task-identity',
    companyId: 'company-1',
    title: 'Identity regression task',
    description: 'The two parents each have a child named Ready.',
    severityId: '',
    statusId: 'closed',
    substatusId: 'closed-ready',
    schedulingQueueId: '',
    topicIds: [],
    commentIds: [],
    employeeIds: [],
    articleIds: [],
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
    schedulingQueue: '',
    regionId: '',
    region: '',
    status: 'Closed',
    subStatus: 'Ready',
    topicLabels: [],
    kbArticles: [],
    teamMember: '',
    nextActionDate: '',
    productOrService: 'service',
    productServiceName: '',
    productId: '',
    serviceId: '',
  })
  const write = (value: unknown): Promise<void> => {
    setCalls(previous => [...previous, value])
    const promise = new Promise<void>((resolve, reject) =>
      pending.current.push({
        reject,
        resolve: () => {
          if (typeof value !== 'object' || value === null)
            throw new Error('Expected an edit payload')
          setTask(previous => {
            const statusId =
              'statusId' in value && typeof value.statusId === 'string'
                ? value.statusId : previous.statusId
            const selectedChild =
              'substatusId' in value && typeof value.substatusId === 'string'
                ? value.substatusId : undefined
            const defaultChild = statusId === previous.statusId
              ? previous.substatusId : subStatuses.find(row => row.statusId === statusId)?._id ?? ''
            const substatusId = selectedChild ?? defaultChild
            return {
              ...previous,
              ...('title' in value && typeof value.title === 'string' && { title: value.title }),
              statusId,
              status: statuses.find(row => row._id === statusId)?.status ?? previous.status,
              substatusId,
              subStatus: subStatuses.find(row => row._id === substatusId)?.subStatus ?? '',
            }
          })
          resolve()
        },
      })
    )
    void promise.catch(() => {})
    return promise
  }
  const subStatuses = reverse ? [...children].reverse() : [...children]
  const onCaseUpdate: NonNullable<InlineShowTaskProps['onCaseUpdate']> = (
    taskId,
    update
  ) => setHistory(previous => [...previous, { taskId, update }])
  const props: InlineShowTaskProps = {
    taskId: task._id,
    taskTitle: task.title,
    createdBy: task.createdBy,
    description: task.description,
    comments: [],
    caseUpdates: [],
    customerAssigned: '',
    severity: 'Normal',
    schedulingQueue: '',
    region: '',
    status: task.status,
    subStatus: task.subStatus,
    statusId: task.statusId,
    substatusId: task.substatusId,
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
    variant: 'employee',
    onEdit: write,
    onComment: () => {},
    onEditComment: () => {},
    onBack: () => {},
    onCaseUpdate,
    severityOptions: [],
    schedulingQueueOptions: [],
    regionOptions: [],
    statusOptions: [...statuses],
    subStatusOptions: subStatuses,
    topicOptions: [],
    knowledgebaseArticleOptions: [],
    teamMemberOptions: [],
    rawServices: [],
    styles: { theme: 'light' },
    meetings: [],
    currentDate: new Date('2026-10-25T12:00:00Z'),
  }
  return (
    <>
      <div
        aria-label="Controlled task save"
        style={{ maxWidth: '100%', overflowX: 'auto' }}
      >
        <button onClick={() => pending.current.shift()?.resolve()}>
          Resolve task write
        </button>
        <button
          onClick={() =>
            pending.current.shift()?.reject(new Error('Task update refused'))
          }
        >
          Reject task write
        </button>
        <button onClick={() => setReverse(previous => !previous)}>
          Refresh task catalog
        </button>
        <pre data-testid="task-edit-calls">{JSON.stringify(calls)}</pre>
        <pre data-testid="task-edit-history">{JSON.stringify(history)}</pre>
        <p data-testid="stored-task-pair">
          {task.statusId}/{task.substatusId}
        </p>
      </div>
      <div style={{ height: 1000 }}>
        {board ? (
          <ProjectBoard
            variant="company"
            boardType="status"
            columns={statuses.map(row => ({
              _id: row._id,
              title: row.status,
              description: '',
            }))}
            tasks={[task]}
            rawStatuses={[...statuses]}
            rawSubStatuses={subStatuses}
            rawTopics={[]}
            rawQueues={[]}
            rawArticles={[]}
            rawEmployees={[]}
            rawServices={[]}
            rawRegions={[]}
            rawSeverityLevels={[]}
            onEdit={write}
            onAdd={() => {}}
            onComment={() => {}}
            onEditComment={() => {}}
            currentUser={{
              _id: 'staff-1',
              firstName: 'Staff',
              lastName: 'User',
            }}
            companyId="company-1"
            customerId=""
            preferDropdown={false}
            styles={{ theme: 'light' }}
            permissions={{ access: 'write' }}
            meetings={[]}
            currentDate={props.currentDate}
            onCaseUpdate={onCaseUpdate}
          />
        ) : (
          <InlineShowTask {...props} />
        )}
      </div>
    </>
  )
}

const meta = {
  title: 'ProjectBoard/Task edit identity',
  component: TaskEditIdentityHarness,
  // The harness is exported for scripts/test-task-edit-identity.ts; it is
  // the component under the stories below, not a story of its own.
  excludeStories: ['TaskEditIdentityHarness'],
} satisfies Meta<typeof TaskEditIdentityHarness>
export default meta
type Story = StoryObj<typeof meta>
/** Duplicate-name identity and retained failed edit through the real detail editor. */
export const Detail: Story = { args: { board: false } }
/** The board must forward stored IDs and the host promise to its real detail editor. */
export const Board: Story = { args: { board: true } }
