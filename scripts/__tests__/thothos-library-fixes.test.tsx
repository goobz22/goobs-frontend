/**
 * Faults ThothOS had to work around, fixed in the library: the half-typed year
 * of a date field, the "0 select" of a table with nothing selected, "Code is
 * invalid" before a code is typed, the phone card's expand button outside a
 * gridcell, and a column resize that ignored touch (ThothOS #5101, #1722,
 * #4202). How they look on a phone is in scripts/test-phone-layout.ts.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act, createElement, useState } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: DateField } =
  await import('../../src/components/Field/Date/DateField')
const { default: ManageRow } =
  await import('../../src/components/DataGrid/ManageRow')
const { default: ConfirmationCodeInputs } =
  await import('../../src/components/ConfirmationCodeInput')
const { default: DataGrid } = await import('../../src/components/DataGrid')
const { useColumnResize } =
  await import('../../src/components/DataGrid/utils/useColumnResize')
import type { ReactElement } from 'react'
import type { ColumnDef } from '../../src/components/DataGrid/types'

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

async function mount(element: ReactElement): Promise<HTMLDivElement> {
  host ??= document.body.appendChild(document.createElement('div'))
  root ??= createRoot(host)
  await act(async () => root!.render(element))
  return host
}
function find<T extends Element>(selector: string): T {
  const found = host!.querySelector<T>(selector)
  if (!found) throw new Error('Expected ' + selector)
  return found
}

/** What a browser does for each keystroke: set the value, fire `input`. */
async function typeInto(
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string
) {
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input),
    'value'
  )!.set!
  await act(async () => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

test('a year typed digit by digit stays in the date field and is reported once', async () => {
  const reported: (Date | null)[] = []
  const Harness = () => {
    const [value, setValue] = useState<Date | null>(new Date(2025, 11, 10))
    return createElement(DateField, {
      label: 'Due date',
      value,
      onChange: (date: Date | null) => {
        reported.push(date)
        setValue(date)
      },
    })
  }
  await mount(createElement(Harness))
  const input = find<HTMLInputElement>('input[type="date"]')
  expect(input.value).toBe('2025-12-10')
  expect(input.max).toBe('9999-12-31')
  for (const partial of ['0002-12-10', '0020-12-10', '0202-12-10']) {
    await typeInto(input, partial)
    expect(input.value).toBe(partial)
  }
  expect(reported).toEqual([])
  await typeInto(input, '2026-12-10')
  expect(reported).toEqual([new Date(2026, 11, 10)])
  expect(input.value).toBe('2026-12-10')
})

test('a date field left with an unfinished year shows the stored date again', async () => {
  await mount(
    createElement(DateField, {
      label: 'Due date',
      value: new Date(2025, 11, 10),
      onChange: () => {},
    })
  )
  const input = find<HTMLInputElement>('input[type="date"]')
  await typeInto(input, '0020-12-10')
  await act(async () => {
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })
  expect(input.value).toBe('2025-12-10')
})

test('Enter on an unfinished year brings the stored date back and saves nothing', async () => {
  let entered = 0
  await mount(
    createElement(
      'div',
      { onKeyDown: () => entered++ },
      createElement(DateField, {
        label: 'Due date',
        value: new Date(2025, 11, 10),
        onChange: () => {},
      })
    )
  )
  const input = find<HTMLInputElement>('input[type="date"]')
  const enter = async () => {
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    })
    await act(async () => {
      input.dispatchEvent(event)
    })
    return event.defaultPrevented
  }
  await typeInto(input, '0026-12-10')
  expect(await enter()).toBe(true)
  expect(input.value).toBe('2025-12-10')
  expect(entered).toBe(0)
  // With a finished date Enter is the form's own again.
  expect(await enter()).toBe(false)
  expect(entered).toBe(1)
})

test('clearing a date field reports no date', async () => {
  const reported: (Date | null)[] = []
  await mount(
    createElement(DateField, {
      label: 'Due date',
      value: new Date(2025, 11, 10),
      onChange: (date: Date | null) => {
        reported.push(date)
      },
    })
  )
  await typeInto(find('input[type="date"]'), '')
  expect(reported).toEqual([null])
})

test('a day held as text is that day west of Greenwich too', async () => {
  const { formatDateForInput, readStoredDate, readStoredDay, readStoredMonth } =
    await import('../../src/components/Field/Date/dateInput')
  const zone = process.env['TZ']
  process.env['TZ'] = 'America/Chicago'
  try {
    expect(new Date('2026-12-10').getDate()).toBe(9)
    expect(formatDateForInput(readStoredDate('2026-12-10'))).toBe('2026-12-10')
    // A moment stays the moment it is.
    expect(readStoredDate('2026-12-10T06:00:00.000Z')?.toISOString()).toBe(
      '2026-12-10T06:00:00.000Z'
    )
    const moment = Date.UTC(2026, 11, 10, 6)
    expect(readStoredDate(moment)?.getTime()).toBe(moment)
    expect(readStoredDate(String(moment))?.getTime()).toBe(moment)
    expect(readStoredDate(new Date(moment))?.getTime()).toBe(moment)
    expect(readStoredDate('')).toBeNull()
    // A phone card's day, and a month, at midnight UTC are the ones it names.
    const utc = '2026-12-01T00:00:00.000Z'
    for (const read of [
      readStoredDay(utc),
      readStoredMonth(utc),
      readStoredMonth(new Date(utc)),
    ])
      expect(formatDateForInput(read)).toBe('2026-12-01')
    expect(formatDateForInput(readStoredDate('0026-12-10'))).toBe('0026-12-10')
  } finally {
    if (zone === undefined) delete process.env['TZ']
    else process.env['TZ'] = zone
  }
})

test('a field bound to a form shows a plain day held as text, and is required as the schema says', async () => {
  const { z } = await import('zod')
  const { default: Form } = await import('../../src/components/Form')
  const { default: DateField } =
    await import('../../src/components/Field/Date/DateField')
  const { default: ComplexTextEditor } =
    await import('../../src/components/ComplexTextEditor')
  const { useFormContext } = await import('../../src/components/Form/context')
  let held: Record<string, unknown> = {}
  const Held = () => {
    held = useFormContext().engine.values as Record<string, unknown>
    return null
  }
  const zone = process.env['TZ']
  process.env['TZ'] = 'America/Chicago'
  try {
    await mount(
      createElement(
        Form,
        {
          schema: z.object({ due: z.string(), notes: z.string().min(1) }),
          initialValues: { due: '2026-12-10', notes: '' },
          onSubmit: () => {},
        } as unknown as React.ComponentProps<typeof Form>,
        createElement(DateField, {
          name: 'due',
        } as React.ComponentProps<typeof DateField>),
        createElement(Held),
        createElement(ComplexTextEditor, {
          name: 'notes',
          label: 'Notes',
          editorType: 'simple',
        } as React.ComponentProps<typeof ComplexTextEditor>)
      )
    )
    expect(find<HTMLInputElement>('input[type="date"]').value).toBe(
      '2026-12-10'
    )
    expect(find('textarea').getAttribute('aria-required')).toBe('true')
    // Cleared and picked again, it is still held as a plain day.
    const due = find<HTMLInputElement>('input[type="date"]')
    await typeInto(due, '')
    expect(due.value).toBe('')
    await typeInto(due, '2026-12-11')
    expect(due.value).toBe('2026-12-11')
    expect(held['due']).toBe('2026-12-11')
  } finally {
    if (zone === undefined) delete process.env['TZ']
    else process.env['TZ'] = zone
  }
})

test('a month is read and written the same way by every grid editor', async () => {
  const { formatDateForInput, readStoredMonth, writeStoredMonth } =
    await import('../../src/components/Field/Date/dateInput')
  const december = readStoredMonth('12/26')
  expect(formatDateForInput(december)).toBe('2026-12-01')
  expect(writeStoredMonth(december)).toBe('12/26')
  expect(formatDateForInput(readStoredMonth('12/2026'))).toBe('2026-12-01')
  // A whole day, as the phone card used to store it.
  expect(formatDateForInput(readStoredMonth('2026-12-01'))).toBe('2026-12-01')
  // A year that two digits cannot carry keeps all four.
  const far = new Date(2055, 5, 1)
  expect(writeStoredMonth(far)).toBe('06/2055')
  expect(readStoredMonth(writeStoredMonth(far))).toEqual(far)
  expect(readStoredMonth('soon')).toBeNull()
  expect(formatDateForInput(readStoredMonth('1226'))).toBe('2026-12-01')
  expect(formatDateForInput(readStoredMonth('122026'))).toBe('2026-12-01')
  expect(formatDateForInput(readStoredMonth('12-26'))).toBe('2026-12-01')
  expect(formatDateForInput(readStoredMonth('2026-12'))).toBe('2026-12-01')
  const moment = new Date(2026, 11, 1, 9)
  expect(readStoredMonth(moment)).toEqual(moment)
  expect(readStoredMonth(moment.toISOString())).toEqual(moment)
  expect(readStoredMonth('26 Dec')).toBeNull()
  expect(readStoredMonth('13/26')).toBeNull()
  expect(readStoredMonth('2026')).toBeNull()
  expect(readStoredMonth('')).toBeNull()
})

test('a cell cleared and then picked again still saves a plain day', async () => {
  const { default: EditableCell } =
    await import('../../src/components/DataGrid/Table/EditableCell')
  const saved: string[] = []
  await mount(
    createElement(EditableCell, {
      column: { field: 'due', headerName: 'Due', type: 'date' },
      value: '2026-12-10',
      editingValue: '',
      onEditingValueChange: value => saved.push(value),
      onSave: () => {},
      onCancel: () => {},
    } as React.ComponentProps<typeof EditableCell>)
  )
  await typeInto(find<HTMLInputElement>('input'), '2026-12-11')
  expect(saved).toEqual(['2026-12-11'])
})

test('a picked day saves as that day east of Greenwich too', async () => {
  const { parseDateInput, writeStoredDate } =
    await import('../../src/components/Field/Date/dateInput')
  const zone = process.env['TZ']
  process.env['TZ'] = 'Asia/Tokyo'
  try {
    const picked = parseDateInput('2026-12-11')!
    expect(writeStoredDate(picked, '2026-12-10')).toBe('2026-12-11')
    expect(writeStoredDate(picked, '12/10/2026')).toBe('2026-12-11')
    // A row that holds instants, or nothing yet, gets an instant.
    expect(writeStoredDate(picked, '')).toBe('2026-12-10T15:00:00.000Z')
    for (const held of ['2026-12-10T06:00:00.000Z', '1796882400000'])
      expect(writeStoredDate(picked, held)).toBe('2026-12-10T15:00:00.000Z')
    expect(writeStoredDate(null, '2026-12-10')).toBe('')
  } finally {
    if (zone === undefined) delete process.env['TZ']
    else process.env['TZ'] = zone
  }
})

const toolbar = (selectedRows: string[], onAdd?: () => void) =>
  createElement(ManageRow, {
    selectedRows,
    handleClose: () => {},
    onDelete: () => {},
    ...(onAdd && { onAdd }),
  } as React.ComponentProps<typeof ManageRow>)

test('a table with nothing selected shows Add and no count', async () => {
  await mount(toolbar([], () => {}))
  const bar = find('[data-grid-managerow]')
  expect(bar.textContent?.trim()).toBe('Add')
  expect(bar.getAttribute('data-empty')).toBeNull()
})

test('a table with nothing selected and no Add shows no toolbar', async () => {
  await mount(toolbar([]))
  const bar = find('[data-grid-managerow]')
  expect(bar.textContent).toBe('')
  expect(bar.getAttribute('data-empty')).toBe('true')
  await mount(toolbar(['a', 'b']))
  expect(bar.textContent).toBe('2selected')
  expect(bar.getAttribute('data-empty')).toBeNull()
})

const code = (value: string, isValid?: boolean) =>
  createElement(ConfirmationCodeInputs, {
    isValid,
    value,
    codeLength: 6,
    onChange: () => {},
    onDisableVerification: () => {},
  })
const verdict = () => find('[role="group"] [role="status"]')

test('a code still being typed is not called invalid', async () => {
  await mount(code('', false))
  expect(verdict().textContent).toBe('')
  expect(verdict().getAttribute('data-valid')).toBeNull()
  await mount(code('12345', false))
  expect(verdict().textContent).toBe('')
  // Complete, but the caller has not checked it.
  await mount(code('123456'))
  expect(verdict().textContent).toBe('')
  await mount(code('123456', false))
  expect(verdict().textContent).toBe('Code is invalid')
  await mount(code('123456', true))
  expect(verdict().textContent).toBe('Code is valid')
})

test('every control of a phone table card sits in a gridcell', async () => {
  const columns: ColumnDef[] = Array.from({ length: 7 }, (_, index) => ({
    field: `f${index}`,
    headerName: `Field ${index}`,
  }))
  const matchMedia = window.matchMedia.bind(window)
  window.matchMedia = query =>
    Object.assign(matchMedia(query), { matches: /max-width/.test(query) })
  try {
    await mount(
      createElement(DataGrid, {
        columns,
        rows: [
          Object.fromEntries([
            ['_id', 'r1'],
            ...columns.map(({ field }) => [field, field + ' value']),
          ]) as { _id: string },
        ],
      } as unknown as React.ComponentProps<typeof DataGrid>)
    )
    const card = find('[role="row"][data-row-id], [role="row"]')
    const buttons = [...card.querySelectorAll('button')]
    expect(buttons.map(button => button.dataset['action'])).toContain('toggle')
    expect(
      buttons.filter(button => !button.closest('[role="gridcell"]'))
    ).toEqual([])
  } finally {
    window.matchMedia = matchMedia
  }
})

test('one finger resizes a column; a second one does not steer it', async () => {
  const widths: [string, number][] = []
  const columns: ColumnDef[] = [
    { field: 'name', headerName: 'Name', width: 200, computedWidth: 200 },
  ]
  const Harness = () => {
    const { updatedColumns, getResizeHandleProps } = useColumnResize({
      columns,
      onColumnResize: (field, width) => {
        widths.push([field, width])
      },
    })
    return createElement(
      'div',
      null,
      createElement('div', {
        ...getResizeHandleProps('name'),
        id: 'handle',
      }),
      createElement('output', null, String(updatedColumns[0]?.width))
    )
  }
  await mount(createElement(Harness))
  const pointer = async (
    target: EventTarget,
    type: string,
    pointerId: number,
    clientX: number
  ) =>
    act(async () => {
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId,
          clientX,
          pointerType: 'touch',
        })
      )
    })
  await pointer(find('#handle'), 'pointerdown', 7, 100)
  await pointer(document, 'pointermove', 8, 400)
  expect(find('output').textContent).toBe('200')
  // Nor does a second finger that lands on a handle take the drag over.
  await pointer(find('#handle'), 'pointerdown', 8, 300)
  await pointer(document, 'pointermove', 7, 140)
  expect(find('output').textContent).toBe('240')
  await pointer(document, 'pointerup', 8, 400)
  expect(widths).toEqual([])
  await pointer(document, 'pointerup', 7, 140)
  expect(widths).toEqual([['name', 240]])
  // A drag the system takes over is no resize.
  await pointer(find('#handle'), 'pointerdown', 9, 100)
  await pointer(document, 'pointermove', 9, 160)
  expect(find('output').textContent).toBe('300')
  await pointer(document, 'pointercancel', 9, 160)
  expect(find('output').textContent).toBe('240')
  expect(widths).toEqual([['name', 240]])
  // Nor is a press that never moves.
  await pointer(find('#handle'), 'pointerdown', 10, 100)
  await pointer(document, 'pointerup', 10, 100)
  expect(widths).toEqual([['name', 240]])
})

test('a cancelled resize leaves a column the browser sized without a width', async () => {
  const columns: ColumnDef[] = [{ field: 'name', headerName: 'Name' }]
  const Harness = () => {
    const { updatedColumns, getResizeHandleProps } = useColumnResize({
      columns,
    })
    return createElement(
      'div',
      null,
      createElement('div', { ...getResizeHandleProps('name'), id: 'handle' }),
      createElement('output', null, String(updatedColumns[0]?.width))
    )
  }
  await mount(createElement(Harness))
  const pointer = async (target: EventTarget, type: string, clientX: number) =>
    act(async () => {
      target.dispatchEvent(
        new PointerEvent(type, { bubbles: true, pointerId: 7, clientX })
      )
    })
  await pointer(find('#handle'), 'pointerdown', 100)
  await pointer(document, 'pointermove', 160)
  expect(find('output').textContent).not.toBe('undefined')
  await pointer(document, 'pointercancel', 160)
  expect(find('output').textContent).toBe('undefined')
})

test('a range can start and end on one day, whatever time the start carries', async () => {
  const { default: DateRange } =
    await import('../../src/components/Field/Date/DateRange')
  const picked: unknown[] = []
  await mount(
    createElement(DateRange, {
      value: { start: new Date(2026, 11, 10, 15), end: null },
      onChange: range => picked.push(range.end),
    } as React.ComponentProps<typeof DateRange>)
  )
  const [, end] = host!.querySelectorAll('input')
  await typeInto(end!, '2026-12-10')
  // A day before the start is no end.
  await typeInto(end!, '2026-12-01')
  expect(picked).toEqual([new Date(2026, 11, 10), null])
})

test('a year typed with two digits is the year it means once the field is left', async () => {
  const reported: (Date | null)[] = []
  const Harness = () => {
    const [value, setValue] = useState<Date | null>(null)
    return createElement(DateField, {
      label: 'Due date',
      value,
      onChange: (date: Date | null) => {
        reported.push(date)
        setValue(date)
      },
    })
  }
  await mount(createElement(Harness))
  const input = find<HTMLInputElement>('input[type="date"]')
  await typeInto(input, '0026-12-10')
  expect(reported).toEqual([])
  await act(async () => {
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })
  expect(reported).toEqual([new Date(2026, 11, 10)])
  expect(input.value).toBe('2026-12-10')
})

test('a short year typed in a table cell is saved when the user clicks away', async () => {
  const { default: EditableCell } =
    await import('../../src/components/DataGrid/Table/EditableCell')
  const saved: string[] = []
  const Harness = () => {
    const [value, setValue] = useState('2025-12-10')
    return createElement(
      'table',
      null,
      createElement(
        'tbody',
        null,
        createElement(
          'tr',
          null,
          createElement(
            'td',
            null,
            createElement(EditableCell, {
              column: { field: 'due', headerName: 'Due', type: 'date' },
              value: '2025-12-10',
              editingValue: value,
              onEditingValueChange: setValue,
              onSave: () => saved.push(value),
              onCancel: () => {},
            } as React.ComponentProps<typeof EditableCell>)
          )
        )
      )
    )
  }
  await mount(createElement(Harness))
  // The cell listens for a press outside it only after the one that opened it.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 120))
  })
  const input = find<HTMLInputElement>('input[type="date"]')
  await act(async () => input.focus())
  await typeInto(input, '0026-12-11')
  await act(async () => {
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  })
  expect(saved).toEqual(['2026-12-11'])
})

test('an editor bound to a form is left only when focus leaves all of it', async () => {
  const { z } = await import('zod')
  const { default: Form } = await import('../../src/components/Form')
  const { default: ComplexTextEditor } =
    await import('../../src/components/ComplexTextEditor')
  await mount(
    createElement(
      Form,
      {
        schema: z.object({ notes: z.string().min(1, 'Write a note') }),
        initialValues: { notes: '' },
        onSubmit: () => {},
      } as unknown as React.ComponentProps<typeof Form>,
      createElement(ComplexTextEditor, {
        name: 'notes',
        label: 'Notes',
        editorType: 'simple',
      } as React.ComponentProps<typeof ComplexTextEditor>)
    )
  )
  const editor = find('[data-component="ComplexTextEditor"]')
  const blurTo = (relatedTarget: Element | null) =>
    act(async () => {
      find('textarea').dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget })
      )
    })
  // An edit is what has the form check itself.
  const text = find<HTMLTextAreaElement>('textarea')
  await typeInto(text, 'a')
  await typeInto(text, '')
  await blurTo(editor.firstElementChild)
  expect(editor.textContent).not.toContain('Write a note')
  await blurTo(null)
  expect(editor.textContent).toContain('Write a note')
})
