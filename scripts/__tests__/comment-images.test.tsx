/**
 * Images on task comments, and tabs a host adds to the task details (ThothOS
 * asked for both). The host stores each image; these pin what the composer does
 * around it: which draft an image joins, what Send hands over, and what a
 * refusal keeps.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement } = await import('react')
const { createRoot } = await import('react-dom/client')
const { InlineShowTask } =
  await import('../../src/components/ProjectBoard/forms/ShowTask/inline')
const { InlineAddTask } =
  await import('../../src/components/ProjectBoard/forms/AddTask/inline')
import type { InlineShowTaskProps } from '../../src/components/ProjectBoard/forms/ShowTask/inline'
import type { InlineAddTaskProps } from '../../src/components/ProjectBoard/forms/AddTask/inline'
import type { CommentImage } from '../../src/components/ProjectBoard/types'

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

/** An upload the test finishes when it wants to. */
function uploads() {
  const open: Array<{
    file: File
    taskId: string
    store: (image: CommentImage) => void
    refuse: (error: unknown) => void
  }> = []
  const onUpload = (file: File, taskId: string) =>
    new Promise<CommentImage>((store, refuse) => {
      open.push({ file, taskId, store, refuse })
    })
  return { open, onUpload }
}

const image = (id: string): CommentImage => ({ _id: id, src: `/images/${id}` })

const showProps = (
  props: Partial<InlineShowTaskProps>
): InlineShowTaskProps => ({
  taskId: 'task-1',
  taskTitle: 'Fix the door',
  createdBy: 'Sam Lee',
  description: 'It sticks.',
  comments: [],
  caseUpdates: [],
  customerAssigned: '',
  severity: '1',
  schedulingQueue: '',
  region: '',
  status: 'Open',
  subStatus: '',
  topics: [],
  knowledgebaseArticles: [],
  teamMemberAssigned: '',
  nextActionDate: '',
  currentUserName: 'Sam Lee',
  productOrService: 'service',
  productServiceName: '',
  productId: '',
  serviceId: '',
  taskAccess: 'write',
  onEdit: () => {},
  onComment: () => {},
  onEditComment: () => {},
  onBack: () => {},
  severityOptions: [],
  schedulingQueueOptions: [],
  regionOptions: [],
  statusOptions: [],
  subStatusOptions: [],
  topicOptions: [],
  knowledgebaseArticleOptions: [],
  teamMemberOptions: [],
  rawServices: [],
  styles: { theme: 'light' },
  meetings: [],
  currentDate: new Date('2026-12-31T12:00:00Z'),
  variant: 'employee',
  ...props,
})

async function show(props: Partial<InlineShowTaskProps>): Promise<void> {
  if (!root) {
    host = document.body.appendChild(document.createElement('div'))
    root = createRoot(host)
  }
  await act(async () =>
    root!.render(createElement(InlineShowTask, showProps(props)))
  )
}

const button = (name: string) => {
  const found = [...host!.querySelectorAll('button')].find(
    candidate =>
      (candidate.getAttribute('aria-label') ?? candidate.textContent) === name
  )
  if (!found) throw new Error(`No button "${name}"`)
  return found
}
const press = async (name: string) => act(async () => button(name).click())
const tab = async (name: string) =>
  act(async () =>
    [...host!.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
      .find(candidate => candidate.textContent === name)!
      .click()
  )
const imagesShown = () =>
  [...host!.querySelectorAll('img')].map(shown => shown.getAttribute('src'))
const alerts = () =>
  [...host!.querySelectorAll('[role="alert"]')].map(alert => alert.textContent)

async function pick(...names: string[]) {
  const input = host!.querySelector<HTMLInputElement>('input[type="file"]')
  if (!input) throw new Error('No image picker')
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: names.map(name => new File(['x'], name, { type: 'image/png' })),
  })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function write(text: string) {
  const field = host!.querySelector<HTMLTextAreaElement>('textarea')!
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    'value'
  )!.set!
  await act(async () => {
    setter.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

test('no control without a host that stores images', async () => {
  await show({})
  await tab('Comments')
  expect(host!.querySelector('input[type="file"]')).toBeNull()
  expect(() => button('Add images')).toThrow()
})

test('Send waits for the upload, hands the image over, and empties the composer', async () => {
  const sent: unknown[] = []
  const { open, onUpload } = uploads()
  await show({
    commentImages: { onUpload },
    onComment: (...args) => {
      sent.push(args)
    },
  })
  await tab('Comments')
  await write('Before and after')
  await pick('door.png')
  expect(open[0]?.taskId).toBe('task-1')
  expect(button('Send Comment').disabled).toBe(true)
  await act(async () => open[0]!.store(image('a')))
  expect(imagesShown()).toEqual(['/images/a'])
  await press('Send Comment')
  expect(sent).toEqual([['Before and after', 'task-1', [image('a')]]])
  expect(imagesShown()).toEqual([])
})

test('images without words are a comment, and an internal one stays marked', async () => {
  const sent: string[] = []
  const { open, onUpload } = uploads()
  await show({
    commentImages: { onUpload },
    onComment: text => {
      sent.push(text)
    },
  })
  await tab('Comments')
  await press('Internal Comments (0)')
  await pick('a.png', 'b.png')
  await act(async () => {
    open[0]!.store(image('a'))
    open[1]!.store(image('b'))
  })
  await press('Add Internal Note')
  expect(sent).toEqual(['[INTERNAL] Added 2 images'])
})

test('an image picked for an internal note never moves to the public composer', async () => {
  const { open, onUpload } = uploads()
  await show({ commentImages: { onUpload } })
  await tab('Comments')
  await press('Internal Comments (0)')
  await pick('private.png')
  await press('External Comments (0)')
  await act(async () => open[0]!.store(image('private')))
  expect(imagesShown()).toEqual([])
  await press('Internal Comments (0)')
  expect(imagesShown()).toEqual(['/images/private'])
})

test('an upload that ends on another tab still joins its comment', async () => {
  const { open, onUpload } = uploads()
  await show({ commentImages: { onUpload } })
  await tab('Comments')
  await pick('door.png')
  await tab('Details')
  await act(async () => open[0]!.store(image('a')))
  await tab('Comments')
  expect(imagesShown()).toEqual(['/images/a'])
})

test('an upload that ends after the task was left joins neither task', async () => {
  const { open, onUpload } = uploads()
  await show({ commentImages: { onUpload } })
  await tab('Comments')
  await pick('door.png')
  await show({ taskId: 'task-2', commentImages: { onUpload } })
  await act(async () => open[0]!.store(image('a')))
  expect(imagesShown()).toEqual([])
  await show({ commentImages: { onUpload } })
  expect(imagesShown()).toEqual([])
  expect(button('Send Comment').disabled).toBe(false)
})

test('a refused image says which file and why, and the rest stay', async () => {
  const { open, onUpload } = uploads()
  await show({ commentImages: { onUpload } })
  await tab('Comments')
  await pick('good.png', 'bad.png')
  await act(async () => {
    open[0]!.store(image('good'))
    open[1]!.refuse(new Error('This file did not pass the virus scan.'))
  })
  const refused = ['bad.png: This file did not pass the virus scan.']
  expect(alerts()).toEqual(refused)
  expect(imagesShown()).toEqual(['/images/good'])
  await press('Remove Image 1')
  expect(alerts()).toEqual(refused)
  await pick('blob.png')
  await act(async () => open[2]!.store({ _id: 'b', src: 'blob:x' }))
  expect(alerts()).toEqual(["blob.png: This image can't be shown."])
})

test('every refused image is named', async () => {
  const { open, onUpload } = uploads()
  await show({ commentImages: { onUpload } })
  await tab('Comments')
  await pick('one.png', 'two.png')
  await act(async () => {
    open[0]!.refuse(new Error('Too large.'))
    open[1]!.refuse(new Error('Not an image.'))
  })
  expect(alerts()).toEqual(['one.png: Too large.two.png: Not an image.'])
})

test('images keep the order they were picked in', async () => {
  const { open, onUpload } = uploads()
  await show({ commentImages: { onUpload } })
  await tab('Comments')
  await pick('before.png', 'after.png')
  await act(async () => open[1]!.store(image('after')))
  await act(async () => open[0]!.store(image('before')))
  expect(imagesShown()).toEqual(['/images/before', '/images/after'])
})

test('an abandoned upload stays out of the next comment, and Send waits for that one', async () => {
  const { open, onUpload } = uploads()
  const props = { commentImages: { onUpload } }
  await show(props)
  await tab('Comments')
  await pick('old.png')
  await show({ ...props, taskId: 'task-2' })
  await show(props)
  await pick('new.png')
  await act(async () => open[0]!.store(image('old')))
  expect(imagesShown()).toEqual([])
  expect(button('Send Comment').disabled).toBe(true)
  await act(async () => open[1]!.store(image('new')))
  expect(imagesShown()).toEqual(['/images/new'])
  expect(button('Send Comment').disabled).toBe(false)
})

test('a refused comment never mixes with one started since', async () => {
  const { open, onUpload } = uploads()
  let refuse: (error: Error) => void = () => {}
  const props = {
    commentImages: { onUpload },
    onComment: () =>
      new Promise<void>((_, reject) => {
        refuse = reject
      }),
  }
  await show(props)
  await tab('Comments')
  await pick('a.png')
  await act(async () => open[0]!.store(image('a')))
  await press('Send Comment')
  expect(button('Remove Image 1').disabled).toBe(true)
  await show({ ...props, taskId: 'task-2' })
  await show(props)
  await pick('b.png')
  await act(async () => open[1]!.store(image('b')))
  await act(async () => refuse(new Error('Offline')))
  expect(imagesShown()).toEqual(['/images/b'])
  expect(host!.querySelector('textarea')?.value).toBe('')
})

test('an internal note edited from scratch stays internal', async () => {
  const saved: unknown[] = []
  await show({
    comments: [
      {
        _id: 'n1',
        text: '[INTERNAL] Added 2 images',
        createdAt: new Date('2026-12-31T12:00:00Z'),
        createdBy: 'Sam Lee',
        editHistory: [],
        images: [image('a'), image('b')],
      },
    ],
    onEditComment: (...args) => {
      saved.push(args)
    },
  })
  await tab('Comments')
  await press('Internal Comments (1)')
  const openEditor = async () =>
    act(async () =>
      host!
        .querySelector<HTMLButtonElement>(
          '[role="tabpanel"] [data-action="edit"]'
        )!
        .click()
    )
  await openEditor()
  await press('Remove Image 1')
  await press('Save')
  await openEditor()
  const editor = host!.querySelector<HTMLTextAreaElement>(
    '[aria-label="Edit comment"]'
  )!
  expect(editor.value).toBe('Added 2 images')
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(editor),
    'value'
  )!.set!
  await act(async () => {
    setter.call(editor, 'New hinge')
    editor.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await press('Save')
  expect(saved).toEqual([
    ['n1', '[INTERNAL] Added an image', [image('b')]],
    ['n1', '[INTERNAL] New hinge', [image('a'), image('b')]],
  ])
})

test('a refused comment keeps its images, here and after a visit elsewhere', async () => {
  const { open, onUpload } = uploads()
  let refuse: (error: Error) => void = () => {}
  const props = {
    commentImages: { onUpload },
    onComment: () =>
      new Promise<void>((_, reject) => {
        refuse = reject
      }),
  }
  await show(props)
  await tab('Comments')
  await pick('door.png')
  await act(async () => open[0]!.store(image('a')))
  await press('Send Comment')
  await act(async () => refuse(new Error('Offline')))
  expect(imagesShown()).toEqual(['/images/a'])
  expect(alerts()).toEqual(['Offline'])

  await press('Send Comment')
  await show({ ...props, taskId: 'task-2' })
  await act(async () => refuse(new Error('Offline')))
  expect(imagesShown()).toEqual([])
  await show(props)
  expect(imagesShown()).toEqual(['/images/a'])
})

test('one comment takes no more than the host allows', async () => {
  const { open, onUpload } = uploads()
  await show({ commentImages: { onUpload, max: 2 } })
  await tab('Comments')
  await pick('a.png', 'b.png', 'c.png')
  expect(open.map(upload => upload.file.name)).toEqual(['a.png', 'b.png'])
  expect(alerts()).toEqual(['A comment takes up to 2 images.'])
  await act(async () => {
    open[0]!.store(image('a'))
    open[1]!.store(image('b'))
  })
  expect(button('Add images').disabled).toBe(true)
  button('Remove Image 1').focus()
  await press('Remove Image 1')
  expect(document.activeElement?.textContent).toBe('Remove')
  expect(imagesShown()).toEqual(['/images/b'])
  expect(button('Add images').disabled).toBe(false)
})

test('a stored comment shows its images, and an unsafe address is not drawn', async () => {
  await show({
    comments: [
      {
        _id: 'c1',
        text: 'Done',
        createdAt: new Date('2026-12-31T12:00:00Z'),
        createdBy: 'Sam Lee',
        editHistory: [],
        images: [
          { ...image('a'), alt: 'The new hinge' },
          { _id: 'x', src: 'javascript:alert(1)' },
        ],
      },
    ],
  })
  await tab('Comments')
  expect(imagesShown()).toEqual(['/images/a'])
  expect(host!.querySelector('img')?.getAttribute('alt')).toBe('The new hinge')
  expect(host!.querySelector('a')?.getAttribute('href')).toBe('/images/a')
})

test('an edit can take an image off, and Cancel keeps it', async () => {
  const saved: unknown[] = []
  await show({
    comments: [
      {
        _id: 'c1',
        text: 'Done',
        createdAt: new Date('2026-12-31T12:00:00Z'),
        createdBy: 'Sam Lee',
        editHistory: [],
        images: [image('a'), image('b')],
      },
    ],
    onEditComment: (...args) => {
      saved.push(args)
    },
  })
  const editComment = async () =>
    act(async () =>
      host!
        .querySelector<HTMLButtonElement>(
          '[role="tabpanel"] [data-action="edit"]'
        )!
        .click()
    )
  await tab('Comments')
  await editComment()
  await press('Remove Image 1')
  expect(imagesShown()).toEqual(['/images/b'])
  await press('Cancel')
  expect(imagesShown()).toEqual(['/images/a', '/images/b'])
  await editComment()
  await press('Remove Image 1')
  await press('Save')
  expect(saved).toEqual([['c1', 'Done', [image('b')]]])
})

test('a host tab shows its content, and one taken away leaves Details open', async () => {
  const driving = {
    id: 'driving',
    label: 'Driving',
    content: createElement('p', null, 'Twelve miles'),
  }
  await show({ extraTabs: [driving] })
  const order = () =>
    [...host!.querySelectorAll('[role="tab"]')].map(item => item.textContent)
  expect(order()).toEqual([
    'Details',
    'Comments',
    'Scheduling',
    'Knowledgebase',
    'Driving',
    'Resolution',
    'Case History',
  ])
  await tab('Driving')
  expect(host!.querySelector('[role="tabpanel"]')?.textContent).toBe(
    'Twelve miles'
  )
  const open = () =>
    host!.querySelector('[role="tab"][aria-selected="true"]')?.textContent
  await show({ extraTabs: [] })
  expect(open()).toBe('Details')
  await show({ extraTabs: [driving] })
  expect(open()).toBe('Details')
})

test('what is typed in a host tab does not show on the next task', async () => {
  const miles = {
    id: 'my miles',
    label: 'Driving',
    content: createElement('input', { defaultValue: '' }),
  }
  await show({ extraTabs: [miles] })
  await tab('Driving')
  const field = () => host!.querySelector<HTMLInputElement>('input')!
  field().value = '12'
  await show({ taskId: 'task-2', extraTabs: [miles] })
  expect(field().value).toBe('')
  const panel = host!.querySelector('[role="tabpanel"]')!
  expect(panel.id).not.toContain(' ')
  expect(
    host!.querySelector(`#${panel.getAttribute('aria-labelledby')}`)
      ?.textContent
  ).toBe('Driving')
})

test('a host tab named like a built-in one does not take its place', async () => {
  await show({
    extraTabs: [{ id: 'comments', label: 'Mine', content: 'my own' }],
  })
  await tab('Comments')
  expect(host!.querySelector('textarea')).not.toBeNull()
  await tab('Mine')
  expect(host!.querySelector('[role="tabpanel"]')?.textContent).toBe('my own')
})

type NewTask = Parameters<InlineAddTaskProps['onAdd']>[0]
async function add(props: Partial<InlineAddTaskProps>): Promise<NewTask[]> {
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
        severityLevels: [],
        statuses: [],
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

test('the new task form takes images for staff, and offers a customer none', async () => {
  const { open, onUpload } = uploads()
  await add({ commentImages: { onUpload } })
  await pick('site.png')
  expect(button('Create Task').disabled).toBe(true)
  await act(async () => open[0]!.store(image('a')))
  expect(button('Create Task').disabled).toBe(false)
  expect(imagesShown()).toEqual(['/images/a'])
  await act(async () => root!.unmount())
  host!.remove()
  await add({ commentImages: { onUpload }, viewerRole: 'customer' })
  expect(host!.querySelector('input[type="file"]')).toBeNull()
})
