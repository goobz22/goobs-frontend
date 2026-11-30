/**
 * A dropdown option emits the same string whichever variant renders it, pinned.
 *
 * `resolveOptionId` is the single home for "which string does a picked option emit": a
 * non-empty `_id`, otherwise the option's own `value`. `FilterSection` picks its variant by
 * option count (Regular below 8, `<SearchableSimple>` at 8 and above), so if the two branches
 * resolved an option differently, a filter would change meaning when its option list grew.
 * That happened: the searchable branch hand-rolled `opt?._id ?? ''`, and every filter whose
 * options carry no `_id` went dead at 8 options, emitting `''` (no filter) for every pick.
 *
 * goobs has no DOM unit harness (see meeting-capability.test.ts), so this file pins the
 * DECISION (the truth table) and the WIRING (both FilterSection branches and the Regular
 * dropdown resolve through the home, and no hand-rolled `_id ?? ''` remains there). The
 * rendered behaviour is pinned consumer-side in ThothOS.
 *
 * Run: bun test ./scripts/__tests__/dropdown-option-id.test.ts
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import {
  heldOptionId,
  optionValueOf,
  resolveOptionId,
  resolveOptionValue,
} from '../../src/components/Field/Dropdown/optionId'

const root = join(import.meta.dir, '..', '..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')

describe('resolveOptionId — the truth table', () => {
  test('an option with an _id emits the _id', () => {
    expect(resolveOptionId({ _id: 'cust-1', value: 'Jane Doe' })).toBe('cust-1')
  })
  test('an option with no _id emits its own value (the dead-filter bug emitted "")', () => {
    expect(resolveOptionId({ value: 'Paused' })).toBe('Paused')
  })
  test('an empty _id counts as absent, as the Regular dropdown always treated it', () => {
    expect(resolveOptionId({ _id: '', value: 'Unassigned' })).toBe('Unassigned')
  })
  test('a null _id counts as absent', () => {
    expect(resolveOptionId({ _id: null, value: 'Open' })).toBe('Open')
  })
  test('a numeric value is coerced to a string', () => {
    expect(resolveOptionId({ value: 3 })).toBe('3')
  })
})

describe('the wiring — every branch resolves through the home', () => {
  const filterSection = read('src/components/Filter/Section/index.tsx')
  const regular = read('src/components/Field/Dropdown/Regular/index.tsx')

  test("FilterSection's searchable branch emits resolveOptionId(opt), not a hand-rolled _id fallback", () => {
    expect(filterSection).toContain('resolveOptionId(')
    expect(filterSection).not.toMatch(/opt\?\._id\s+as\s+string\)\s*\?\?\s*''/)
    expect(filterSection).not.toMatch(/_id[^\n]{0,20}\?\?\s*''/)
  })

  test("the Regular dropdown's handleSelect resolves through the same home", () => {
    expect(regular).toContain('resolveOptionId(')
  })

  test("the DataGrid toolbar maps the emitted string back to its option through the same home", () => {
    // It used to match `String(opt._id ?? '') === resolvedValue`, so the '' a dead searchable
    // filter emitted matched the FIRST option without an _id: a pick of "Paused" filtered by
    // whatever option happened to be listed first.
    const dataGrid = read('src/components/DataGrid/index.tsx')
    expect(dataGrid).toContain('resolveOptionId(opt) === resolvedValue')
    expect(dataGrid).not.toMatch(/String\(opt\._id \?\? ''\) === resolvedValue/)
  })

  test('the planted defect is caught: the old hand-rolled line fails the wiring check', () => {
    const planted = "onChange={opt => d.onChange((opt?._id as string) ?? '')}"
    expect(planted).toMatch(/_id[^\n]{0,20}\?\?\s*''/)
  })

  test('MultiSelect emits resolveOptionId, not option._id || option.value', () => {
    const source = read('src/components/Field/Dropdown/MultiSelect/index.tsx')
    expect(source).toContain('resolveOptionId(')
    expect(source).not.toMatch(/option\._id\s*\|\|\s*option\.value/)
  })

  test('CalendarFilters emits resolveOptionId, not opt._id || opt.value', () => {
    const source = read('src/components/BigCalendar/CalendarFilters.tsx')
    expect(source).toContain('resolveOptionId(')
    expect(source).not.toMatch(/opt\._id\s*\|\|\s*opt\.value/)
  })

  test('EditableCell maps option ids through resolveOptionId', () => {
    const source = read('src/components/DataGrid/Table/EditableCell/index.tsx')
    expect(source).toContain('resolveOptionId(')
    expect(source).not.toMatch(/opt\._id\s*\|\|\s*String\(opt\.value\)/)
  })

  test('AddCard maps option ids through resolveOptionId', () => {
    const source = read('src/components/DataGrid/MobileCardView/AddCard.tsx')
    expect(source).toContain('resolveOptionId(')
    expect(source).not.toMatch(/opt\._id\s*\|\|\s*String\(opt\.value\)/)
  })

  test('CardField maps option ids through resolveOptionId', () => {
    const source = read('src/components/DataGrid/MobileCardView/CardField.tsx')
    expect(source).toContain('resolveOptionId(')
    expect(source).not.toMatch(/opt\._id\s*\|\|\s*String\(opt\.value\)/)
  })

  test('a planted _id || value fork still matches the wiring check', () => {
    const planted = 'handleToggle(option._id || option.value)'
    expect(planted).toMatch(/option\._id\s*\|\|\s*option\.value/)
  })
})

// Code review round 17 of goobs-frontend#87: a pick of the option a dropdown
// already holds is no change. The held option is told by the string it emits;
// a label two options carry cannot tell it, so such a pick always reports.
describe('heldOptionId — which option a dropdown holds', () => {
  const statuses = [
    { value: 'Open', _id: 'open' },
    { value: 'Closed', _id: 'closed' },
  ]
  const twins = [
    { value: 'Billing', _id: 'topic-1' },
    { value: 'Billing', _id: 'topic-2' },
  ]
  test('an id names its option', () => {
    expect(heldOptionId(statuses, 'closed')).toBe('closed')
    expect(heldOptionId(twins, 'topic-2')).toBe('topic-2')
  })
  test('a label one option carries names that option (an uncontrolled dropdown holds labels)', () => {
    expect(heldOptionId(statuses, 'Open')).toBe('open')
  })
  test('a label two options carry names neither', () => {
    expect(heldOptionId(twins, 'Billing')).toBeNull()
  })
  test('an option without an _id is named by its value', () => {
    expect(heldOptionId([{ value: 'Low' }, { value: 'High' }], 'High')).toBe('High')
  })
  test('a value no option carries, or none, names nothing', () => {
    expect(heldOptionId(statuses, 'archived')).toBeNull()
    expect(heldOptionId(statuses, null)).toBeNull()
    expect(heldOptionId(statuses, undefined)).toBeNull()
  })
})

// Code review round 18 of goobs-frontend#87: SearchableSimple's bound write
// was one more hand-rolled `option._id ?? option.value` (an empty _id wrote
// ''), after FilterSection, MultiSelect, CalendarFilters, EditableCell,
// AddCard and CardField. A class this repeated gets a scan of the whole
// source, not a file at a time: no option resolves its own `_id` with a
// fallback to its `value` outside the home.
describe('the class — no hand-rolled option-id fallback anywhere in src', () => {
  const FORK =
    /\b(\w+)\??\._id(?:\s+as\s+\w+)?\)?\s*(?:\?\?|\|\|)\s*(?:String\()?\1\??\.value\b/
  const forks = (source: string) =>
    source
      .split('\n')
      .map((line, index) => ({ line: line.trim(), at: index + 1 }))
      .filter(({ line }) => FORK.test(line))
  test('the planted forks are caught, the home and row ids are not', () => {
    expect(forks('bindingWriteId?.(option._id ?? option.value)')).toHaveLength(1)
    expect(forks('handleToggle(option._id || option.value)')).toHaveLength(1)
    expect(forks('const id = opt._id || String(opt.value)')).toHaveLength(1)
    expect(forks('const id = (opt?._id as string) ?? opt?.value')).toHaveLength(1)
    expect(forks('const rowId = String(row._id ?? row.id)')).toHaveLength(0)
    expect(forks('bindingWriteId?.(resolveOptionId(option))')).toHaveLength(0)
  })
  test('every source file resolves option ids through resolveOptionId', () => {
    const found: string[] = []
    for (const rel of new Bun.Glob('src/**/*.{ts,tsx}').scanSync({ cwd: root })) {
      const path = rel.split(sep).join('/')
      if (path === 'src/components/Field/Dropdown/optionId.ts') continue
      for (const { line, at } of forks(read(path))) found.push(`${path}:${at}: ${line}`)
    }
    expect(found).toEqual([])
  })
})

// Code review round 19 of goobs-frontend#87.
describe('heldOptionId — a string that names two options names neither', () => {
  test("a label that is also another option's resolved id", () => {
    // An uncontrolled dropdown holding the label 'Red' of r1; the second
    // option resolves to 'Red' too.
    expect(heldOptionId([{ value: 'Red', _id: 'r1' }, { value: 'Red' }], 'Red')).toBeNull()
    expect(heldOptionId([{ value: 'a', _id: 'b' }, { value: 'b', _id: 'c' }], 'b')).toBeNull()
  })
  test('an option named by its id and its own label is still one option', () => {
    expect(heldOptionId([{ value: 'Low' }, { value: 'High' }], 'High')).toBe('High')
  })
})

describe('resolveOptionValue — the stored value keeps its type', () => {
  test('an _id when it carries one, otherwise the value as it is', () => {
    expect(resolveOptionValue({ value: 2 })).toBe(2)
    expect(resolveOptionValue({ value: 2, _id: '' })).toBe(2)
    expect(resolveOptionValue({ value: 'High', _id: null })).toBe('High')
    expect(resolveOptionValue({ value: 2, _id: 'level-2' })).toBe('level-2')
  })
  test('resolveOptionId is its string form', () => {
    for (const option of [{ value: 2 }, { value: 'High', _id: '' }, { value: 1, _id: 'x' }])
      expect(resolveOptionId(option)).toBe(String(resolveOptionValue(option)))
  })
})

describe('optionValueOf — the emitted string back to the option it names', () => {
  test("the option's typed value, or the string itself when no option emits it", () => {
    const levels = [{ value: 1 }, { value: 2 }]
    expect(optionValueOf(levels, '2')).toBe(2)
    expect(optionValueOf([{ value: 'High', _id: 'h' }], 'h')).toBe('h')
    expect(optionValueOf(levels, '9')).toBe('9')
  })
})
