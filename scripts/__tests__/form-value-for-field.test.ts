/**
 * valueForField stores the form of a bound value the field's schema accepts.
 * Code review round 30 of goobs-frontend#87: a number that failed a RANGE
 * check under a schema that also accepts strings was stored as its string,
 * which passed, so the range error never showed. A number becomes its string
 * only when its type was the reason the schema refused it.
 */
import { expect, test } from 'bun:test'
import { z } from 'zod'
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

test('a picked date is stored as the text its schema holds', () => {
  const day = new Date(2026, 11, 11)
  expect(valueForField(field(z.iso.date()), 'value', day)).toBe('2026-12-11')
  expect(valueForField(field(z.string().optional()), 'value', day)).toBe('2026-12-11')
  expect(valueForField(field(z.iso.datetime()), 'value', day)).toBe(day.toISOString())
  expect(valueForField(field(z.date()), 'value', day)).toBe(day)
  expect(valueForField(field(z.coerce.date()), 'value', day)).toBe(day)
})
