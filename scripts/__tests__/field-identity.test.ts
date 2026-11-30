/**
 * A form field's test selector, pinned: one formula, from one home.
 *
 * `data-field-name` is the selector a field can rename (`dataFieldName`). It
 * used to be hand-rolled at about 40 roots, and the Form once read which
 * controls its engine validates from it (code review round 12 of
 * goobs-frontend#87, wrong once a field is renamed). Round 14 gave it one
 * home, src/components/Field/Shell/identity.ts; round 15 removed the Form's
 * ownership decision altogether (the engine validates first, and every native
 * constraint holds after), and with it the `data-form-field` binding attribute
 * that decision needed. This file pins the home's truth table: the selector is
 * byte-identical to what the roots emitted (`dataFieldName ?? name`, or
 * `dataFieldName` alone on a shell's inner control, or the column field on a
 * DataGrid cell), and no identity emits anything else. lint:field-identity
 * keeps every root on the home; the Form stories (Validation/*) pin the
 * validation behaviour in a real browser.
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
  test('a named field: the selector is its name', () => {
    expect(fieldIdentity('email')).toEqual({ 'data-field-name': 'email' })
  })
  test('a renamed field: the selector is the rename (the round-13 case)', () => {
    expect(fieldIdentity('email', 'contact-email')).toEqual({
      'data-field-name': 'contact-email',
    })
  })
  test('a field with only a selector (the round-14 case)', () => {
    expect(fieldIdentity(undefined, 'search')).toEqual({
      'data-field-name': 'search',
    })
  })
  // Code review rounds 18 and 19 of goobs-frontend#87: about 40 roots emitted
  // data-field-name="" for an empty selector and ConfirmationCodeInput none.
  // An empty selector selects nothing (and a [data-field-name] query would
  // list the field as if it had one): no root emits it.
  test('an empty selector is no selector: the attribute is left out', () => {
    expect(fieldIdentity('')).toEqual({ 'data-field-name': undefined })
    expect(fieldIdentity('email', '')).toEqual({ 'data-field-name': undefined })
  })
  test('the selector is dataFieldName ?? name, when not empty, for every combination', () => {
    for (const name of names)
      for (const rename of renames)
        expect(fieldIdentity(name, rename)['data-field-name']).toBe(
          (rename ?? name) || undefined
        )
  })
})

describe('innerControlIdentity — a control inside a FieldShell', () => {
  test('repeats the selector only when the field was renamed', () => {
    expect(innerControlIdentity(undefined)).toEqual({
      'data-field-name': undefined,
    })
    expect(innerControlIdentity('price')).toEqual({ 'data-field-name': 'price' })
  })
  test('the selector is dataFieldName alone, when not empty, for every rename', () => {
    for (const rename of renames)
      expect(innerControlIdentity(rename)['data-field-name']).toBe(
        rename || undefined
      )
  })
})

describe('columnCellIdentity — a DataGrid cell', () => {
  test('carries the column field as its selector', () => {
    expect(columnCellIdentity('email')).toEqual({ 'data-field-name': 'email' })
  })
})

test('no identity emits anything but the selector (no binding attribute)', () => {
  const emitted = [
    ...names.flatMap(name =>
      renames.map(rename => fieldIdentity(name, rename))
    ),
    ...renames.map(rename => innerControlIdentity(rename)),
    columnCellIdentity('email'),
  ]
  for (const attributes of emitted)
    expect(Object.keys(attributes)).toEqual(['data-field-name'])
})
