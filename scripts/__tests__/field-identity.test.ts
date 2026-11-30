/**
 * A form field's identity, pinned: the test selector and the binding are
 * different facts, emitted together from one home.
 *
 * `data-field-name` is the selector a field can rename (`dataFieldName`);
 * `data-form-field` is the `name` the Form engine binds it by. The Form read
 * ownership from the selector (code review round 12 of goobs-frontend#87,
 * wrong once a field is renamed) and then from "is a goobs field at all"
 * (round 13, wrong for a goobs field the schema does not have). Round 14 put
 * the binding in the DOM, from src/components/Field/Shell/identity.ts, and the
 * Form reads that. This file pins the home's truth table: the selector is
 * byte-identical to what the roots emitted (`dataFieldName ?? name`, or
 * `dataFieldName` alone on a shell's inner control, or the column field on a
 * DataGrid cell), and the binding is the `name` whatever the selector says.
 * lint:field-identity keeps every root on the home; the Form stories
 * (Validation/*) pin the behaviour in a real browser.
 *
 * Run: bun test ./scripts/__tests__/field-identity.test.ts
 */
import { describe, expect, test } from 'bun:test'
import {
  columnCellIdentity,
  fieldIdentity,
  innerControlIdentity,
} from '../../src/components/Field/Shell/identity'

const names = ['email', '', undefined] as const
const renames = ['contact-email', '', undefined] as const

describe('fieldIdentity — a field root', () => {
  test('a bound field: selector and binding are its name', () => {
    expect(fieldIdentity('email')).toEqual({
      'data-field-name': 'email',
      'data-form-field': 'email',
    })
  })
  test('a renamed bound field keeps its binding (the round-13 case)', () => {
    expect(fieldIdentity('email', 'contact-email')).toEqual({
      'data-field-name': 'contact-email',
      'data-form-field': 'email',
    })
  })
  test('a field with only a selector is bound to nothing (the round-14 case)', () => {
    expect(fieldIdentity(undefined, 'search')).toEqual({
      'data-field-name': 'search',
      'data-form-field': undefined,
    })
  })
  test('an empty name binds nothing; its selector stays as the roots emitted it', () => {
    expect(fieldIdentity('')).toEqual({
      'data-field-name': '',
      'data-form-field': undefined,
    })
  })
  test('the selector is dataFieldName ?? name for every combination', () => {
    for (const name of names)
      for (const rename of renames)
        expect(fieldIdentity(name, rename)['data-field-name']).toBe(
          rename ?? name
        )
  })
})

describe('innerControlIdentity — a control inside a FieldShell', () => {
  test('repeats the selector only when the field was renamed', () => {
    expect(innerControlIdentity('amount', undefined)).toEqual({
      'data-field-name': undefined,
      'data-form-field': 'amount',
    })
    expect(innerControlIdentity('amount', 'price')).toEqual({
      'data-field-name': 'price',
      'data-form-field': 'amount',
    })
  })
  test('the selector is dataFieldName alone for every combination', () => {
    for (const name of names)
      for (const rename of renames)
        expect(innerControlIdentity(name, rename)['data-field-name']).toBe(
          rename
        )
  })
})

describe('columnCellIdentity — a DataGrid cell', () => {
  test('carries the column field as its selector and no binding', () => {
    expect(columnCellIdentity('email')).toEqual({ 'data-field-name': 'email' })
    expect('data-form-field' in columnCellIdentity('email')).toBe(false)
  })
})
