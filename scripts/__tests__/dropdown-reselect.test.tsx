/**
 * A pick of the option already selected is not a change.
 *
 * The Dropdown called `onChange` for every pick, the selected option included
 * (a native `<select>` fires no change event then). A consumer that derives
 * state from a change paid for it: the task form's Status handler clears the
 * sub-status on a new parent, so re-picking the current status wrote an empty
 * sub-status and logged a change nobody made (code review round 17 of
 * goobs-frontend#87). Re-picking closes the menu and reports nothing.
 */
import { afterAll, afterEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { unregisterDom } from './dom'
GlobalRegistrator.register()
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const { act } = await import('react')
const { createRoot } = await import('react-dom/client')
const { default: Dropdown } = await import(
  '../../src/components/Field/Dropdown/Regular'
)

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})
afterAll(unregisterDom)

const options = [
  { value: 'Open', _id: 'open' },
  { value: 'Closed', _id: 'closed' },
]

async function renderDropdown(element: React.ReactElement) {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => root!.render(element))
}

async function pick(label: string) {
  const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')
  if (!trigger) throw new Error('no combobox')
  await act(async () => trigger.click())
  const option = Array.from(
    document.querySelectorAll<HTMLElement>('[role="option"]')
  ).find(node => node.textContent?.trim() === label)
  if (!option) throw new Error(`no option ${label}`)
  await act(async () => option.click())
}

test('a controlled dropdown reports a pick of another option, never of the selected one', async () => {
  const changes: string[] = []
  await renderDropdown(
    <Dropdown
      label="Status"
      options={options}
      value="closed"
      onChange={value => changes.push(value)}
    />
  )
  await pick('Closed')
  expect(changes).toEqual([])
  // The menu closed all the same.
  expect(document.querySelector('[role="listbox"]')).toBeNull()
  await pick('Open')
  expect(changes).toEqual(['open'])
})

test('an uncontrolled dropdown reports its first pick and not a repeat of it', async () => {
  const changes: string[] = []
  await renderDropdown(
    <Dropdown
      label="Status"
      options={options}
      onChange={value => changes.push(value)}
    />
  )
  await pick('Open')
  await pick('Open')
  expect(changes).toEqual(['open'])
})

async function pickAt(index: number) {
  const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')
  if (!trigger) throw new Error('no combobox')
  await act(async () => trigger.click())
  const option = document.querySelectorAll<HTMLElement>('[role="option"]')[index]
  if (!option) throw new Error(`no option #${index}`)
  await act(async () => option.click())
}

const twins = [
  { value: 'Billing', _id: 'topic-1' },
  { value: 'Billing', _id: 'topic-2' },
]

test('a pick between same-named options is always reported (the held label names neither)', async () => {
  const changes: string[] = []
  await renderDropdown(
    <Dropdown
      label="Topic"
      options={twins}
      value="Billing"
      onChange={value => changes.push(value)}
    />
  )
  await pickAt(1)
  expect(changes).toEqual(['topic-2'])
})

test('a held id tells same-named options apart', async () => {
  const changes: string[] = []
  await renderDropdown(
    <Dropdown
      label="Topic"
      options={twins}
      value="topic-2"
      onChange={value => changes.push(value)}
    />
  )
  await pickAt(1)
  expect(changes).toEqual([])
  await pickAt(0)
  expect(changes).toEqual(['topic-1'])
})

test('the searchable dropdown reports a pick of another option, never of the held one', async () => {
  const { default: SearchableSimple } = await import(
    '../../src/components/Field/Dropdown/SearchableSimple'
  )
  const changes: (string | undefined)[] = []
  await renderDropdown(
    <SearchableSimple
      label="Status"
      options={options}
      value="closed"
      onChange={option => changes.push(option?._id ?? undefined)}
    />
  )
  await pick('Closed')
  expect(changes).toEqual([])
  await pick('Open')
  expect(changes).toEqual(['open'])
})

// Code review round 18 of goobs-frontend#87: the searchable dropdown wrote
// `option._id ?? option.value` to a bound form, so an option with an empty
// `_id` wrote '' (the empty value), unlike the id every other path resolves
// (resolveOptionId). Its pick looked like no pick, a pick of another such
// option left the field on the first, and a re-pick was reported again.
test('a bound searchable dropdown stores the resolved id of an option with an empty _id', async () => {
  const { default: SearchableSimple } = await import(
    '../../src/components/Field/Dropdown/SearchableSimple'
  )
  const { default: Form } = await import('../../src/components/Form')
  const { z } = await import('zod')
  const priorities = [
    { value: 'Low', _id: '' },
    { value: 'High', _id: '' },
  ]
  const changes: (string | number | undefined)[] = []
  const submitted: unknown[] = []
  await renderDropdown(
    <Form
      schema={z.object({ priority: z.string() })}
      initialValues={{ priority: '' }}
      onSubmit={values => {
        submitted.push(values)
      }}
    >
      <SearchableSimple
        name="priority"
        label="Priority"
        options={priorities}
        onChange={option => changes.push(option?.value)}
      />
      <button type="submit">Submit</button>
    </Form>
  )
  await pick('High')
  expect(host!.querySelector('[role="combobox"]')?.textContent).toContain('High')
  await pick('High')
  expect(changes).toEqual(['High'])
  await act(async () =>
    host!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  )
  expect(submitted).toEqual([{ priority: 'High' }])
})

// Code review round 19 of goobs-frontend#87: resolveOptionId is a string, so
// the bound write through it stored '2' for an option whose value is 2, and a
// numeric schema refused the form. The stored value keeps the option's type.
test('a bound searchable dropdown stores a numeric option value as a number', async () => {
  const { default: SearchableSimple } = await import(
    '../../src/components/Field/Dropdown/SearchableSimple'
  )
  const { default: Form } = await import('../../src/components/Form')
  const { z } = await import('zod')
  const submitted: unknown[] = []
  await renderDropdown(
    <Form
      schema={z.object({ level: z.number() })}
      initialValues={{ level: 1 }}
      onSubmit={values => {
        submitted.push(values)
      }}
    >
      <SearchableSimple
        name="level"
        label="Level"
        options={[{ value: 1 }, { value: 2 }]}
      />
      <button type="submit">Submit</button>
    </Form>
  )
  await pick('2')
  await act(async () =>
    host!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  )
  expect(submitted).toEqual([{ level: 2 }])
})

// Code review round 19 of goobs-frontend#87: an uncontrolled dropdown holds
// the picked option's label. An option without an _id whose value is that
// label resolved to the same string, so it counted as held and its pick was
// dropped: the consumer kept 'r1'. A held string that names different options
// by id and by label names neither: the pick is reported.
test('an uncontrolled dropdown reports a pick of a same-named option without an _id', async () => {
  const changes: string[] = []
  await renderDropdown(
    <Dropdown
      label="Colour"
      options={[{ value: 'Red', _id: 'r1' }, { value: 'Red' }]}
      onChange={value => changes.push(value)}
    />
  )
  await pickAt(0)
  await pickAt(1)
  expect(changes).toEqual(['r1', 'Red'])
})

// Code review round 20 of goobs-frontend#87: the Regular dropdown bound in a
// form stored the option 2 as '2' (the same bug round 19 fixed in
// SearchableSimple), so a numeric schema refused the form. The form stores
// the typed value; onChange still receives the string.
test('a bound dropdown stores a numeric option value as a number, and onChange gets its string', async () => {
  const { default: Form } = await import('../../src/components/Form')
  const { z } = await import('zod')
  const submitted: unknown[] = []
  const changes: string[] = []
  await renderDropdown(
    <Form
      schema={z.object({ level: z.number() })}
      initialValues={{ level: 1 }}
      onSubmit={values => {
        submitted.push(values)
      }}
    >
      <Dropdown
        name="level"
        label="Level"
        options={[{ value: 1 }, { value: 2 }]}
        onChange={value => changes.push(value)}
      />
      <button type="submit">Submit</button>
    </Form>
  )
  await pick('2')
  expect(changes).toEqual(['2'])
  await act(async () =>
    host!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  )
  expect(submitted).toEqual([{ level: 2 }])
})

// Code review round 21 of goobs-frontend#87: Form.AutoFields renders an enum
// as an explicitly valued Dropdown and passed its string onChange straight to
// the engine, so a numeric enum stored '2' and its own schema refused it.
test('an AutoFields numeric enum stores the picked number', async () => {
  const { default: Form } = await import('../../src/components/Form')
  const { z } = await import('zod')
  const submitted: unknown[] = []
  await renderDropdown(
    <Form
      schema={z.object({ level: z.enum({ Low: 1, High: 2 }) })}
      initialValues={{ level: 1 }}
      onSubmit={values => {
        submitted.push(values)
      }}
    >
      <Form.AutoFields theme="light" />
      <button type="submit">Submit</button>
    </Form>
  )
  await pick('2')
  await act(async () =>
    host!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  )
  expect(submitted).toEqual([{ level: 2 }])
})

// Code review rounds 25 and 26 of goobs-frontend#87: the held option is the
// `value` prop, as in a controlled native <select>. Round 25 treated a pick
// back to it as a change while an earlier pick was pending (a parent that
// applies changes asynchronously); round 26 found that a REFUSED pick looks
// the same from the dropdown, so after a refusal the option shown re-fired
// onChange for an unchanged value (the round-17 bug: a consumer clearing a
// child on change wiped it). The option shown is no change, refused pick or
// pending one; a refused pick can be sent again.
test('after a refused pick, the option shown is still no change', async () => {
  const changes: string[] = []
  await renderDropdown(
    <Dropdown
      label="Status"
      options={options}
      value="closed"
      onChange={value => changes.push(value)}
    />
  )
  // The parent refuses Open: the value stays Closed.
  await pick('Open')
  await pick('Closed')
  expect(changes).toEqual(['open'])
  // The refused pick can be sent again.
  await pick('Open')
  expect(changes).toEqual(['open', 'open'])
})

test('the searchable dropdown: after a refused pick, the option shown is still no change', async () => {
  const { default: SearchableSimple } = await import(
    '../../src/components/Field/Dropdown/SearchableSimple'
  )
  const changes: (string | undefined)[] = []
  await renderDropdown(
    <SearchableSimple
      label="Status"
      options={options}
      value="closed"
      onChange={option => changes.push(option?._id ?? undefined)}
    />
  )
  await pick('Open')
  await pick('Closed')
  expect(changes).toEqual(['open'])
})

// Code review round 27 of goobs-frontend#87: since round 20 a bound dropdown
// stores an option's value with its type, so numeric options under a STRING
// schema stored 2025 and the form refused it ("Expected string, received
// number") with an error the user could not fix. A bound write stores the
// value the field's schema accepts: the option's own value when it does, else
// its string form (the round-20 numeric schema still gets a number).
for (const variant of ['Regular', 'SearchableSimple'] as const) {
  test(`a bound ${variant} dropdown stores a numeric option as a string under a string schema`, async () => {
    const { default: Form } = await import('../../src/components/Form')
    const { z } = await import('zod')
    const Picker =
      variant === 'Regular'
        ? Dropdown
        : (await import('../../src/components/Field/Dropdown/SearchableSimple'))
            .default
    const submitted: unknown[] = []
    await renderDropdown(
      <Form
        schema={z.object({ year: z.string() })}
        initialValues={{ year: '' }}
        onSubmit={values => {
          submitted.push(values)
        }}
      >
        <Picker name="year" label="Year" options={[{ value: 2025 }, { value: 2026 }]} />
        <button type="submit">Submit</button>
      </Form>
    )
    await pick('2026')
    await act(async () =>
      host!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    )
    expect(submitted).toEqual([{ year: '2026' }])
  })
}
