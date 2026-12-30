/**
 * valueForField stores the form of a bound value the field's schema accepts.
 * Code review round 30 of goobs-frontend#87: a number that failed a RANGE
 * check under a schema that also accepts strings was stored as its string,
 * which passed, so the range error never showed. A number becomes its string
 * only when its type was the reason the schema refused it.
 */
import { expect, test } from 'bun:test'
import { z } from 'zod'
import { dateForField } from '../../src/components/Field/Date/dateForField'
import { readStoredDate } from '../../src/components/Field/Date/dateInput'
import { valueForField } from '../../src/components/Form/schema'

const field = (schema: z.ZodType) => z.object({ value: schema })

test('a number under a string schema is stored as its string', () => {
  expect(valueForField(field(z.string()), 'value', 2026)).toBe('2026')
  expect(valueForField(field(z.string().optional()), 'value', 2026)).toBe('2026')
  expect(valueForField(field(z.enum(['2025', '2026'])), 'value', 2026)).toBe('2026')
})

test('a number the schema accepts stays a number', () => {
  expect(valueForField(field(z.number()), 'value', 3)).toBe(3)
  expect(valueForField(field(z.union([z.number(), z.string()])), 'value', 3)).toBe(3)
})

test('a number refused for its range is never turned into a string that passes', () => {
  expect(valueForField(field(z.union([z.number().min(5), z.string()])), 'value', 3)).toBe(3)
  expect(valueForField(field(z.number().min(5)), 'value', 3)).toBe(3)
})

test('a nested field is found by its dotted path', () => {
  const schema = z.object({ items: z.array(z.object({ year: z.string() })) })
  expect(valueForField(schema, 'items.0.year', 2026)).toBe('2026')
})

test('a number refused for its value, under any union, stays a number', () => {
  expect(valueForField(field(z.union([z.literal(5), z.string()])), 'value', 3)).toBe(3)
  expect(valueForField(field(z.union([z.int(), z.string()])), 'value', 3.5)).toBe(3.5)
  expect(valueForField(field(z.union([z.number(), z.string()])), 'value', NaN)).toBe(NaN)
})

test('a number every union branch refuses for its type is stored as its string', () => {
  expect(valueForField(field(z.union([z.object({ a: z.string() }), z.string()])), 'value', 3)).toBe('3')
  expect(valueForField(field(z.enum(['2025']).nullable()), 'value', 2025)).toBe('2025')
})

test('a picked date is stored as its schema and the held value have it', () => {
  const day = new Date(2026, 11, 11)
  const store = (schema: z.ZodType, held?: unknown) =>
    dateForField(field(schema), 'value', day, held)
  expect(store(z.iso.date(), '2026-12-10')).toBe('2026-12-11')
  expect(store(z.string().optional())).toBe('2026-12-11')
  expect(store(z.string(), '2026-12-10T06:30:00.000Z')).toBe(day.toISOString())
  expect(store(z.iso.datetime())).toBe(day.toISOString())
  expect(store(z.date())).toBe(day)
  // Text it held stays text, also where the schema would take a date.
  expect(store(z.coerce.date(), '2026-12-10')).toBe('2026-12-11')
  // A held date stays the moment it is, midnight UTC (6 PM in Chicago) included.
  const evening = new Date('2026-12-10')
  expect(readStoredDate(evening)).toBe(evening)
  expect(store(z.date(), evening)).toBe(day)
  expect(store(z.date(), new Date(2026, 11, 10, 9, 30))).toBe(day)
  // Refused for its value: that error is the one to show.
  expect(store(z.date().max(new Date(2026, 0, 1)))).toBe(day)
})

test('a cleared date is what the schema takes for nothing', () => {
  const clear = (schema: z.ZodType) => dateForField(field(schema), 'value', null, '2026-12-10')
  // A plain string is required, and would take ''.
  expect(clear(z.string())).toBeNull()
  expect(clear(z.string().optional())).toBe('')
  const nested = z.object({ items: z.array(z.object({ due: z.string() })) })
  expect(dateForField(nested, 'items.0.due', null, '2026-12-10')).toBeNull()
  expect(clear(z.iso.date().optional())).toBeUndefined()
  expect(clear(z.date().nullable())).toBeNull()
  expect(clear(z.coerce.date().optional())).toBeUndefined()
  // Required: nothing fits, so the schema's own error shows, and a coerced
  // null is never sent as 1 January 1970.
  expect(clear(z.string().min(1, 'Pick a date'))).toBe('')
  expect(clear(z.iso.date())).toBe('')
  expect(clear(z.coerce.date())).toBeUndefined()
  expect(clear(z.date())).toBeUndefined()
})

test('a time bound to text is left alone: only a date field stores a day', () => {
  const time = new Date(2026, 11, 11, 14, 30)
  expect(valueForField(field(z.string()), 'value', time)).toBe(time)
})
