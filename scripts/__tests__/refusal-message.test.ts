/**
 * A refused write must always be announced in words. A host can reject with
 * an Error that has no message, or with something that is not an Error at
 * all; refusalMessage turns any of them into a sentence the user can read.
 */
import { expect, test } from 'bun:test'
import { refusalMessage } from '../../src/utils/refusalMessage'

const fallback = 'The change could not be saved. Try again.'

test('an Error with a message is shown as is', () => {
  expect(refusalMessage(new Error('Task update refused'), fallback)).toBe(
    'Task update refused'
  )
})

test('an Error with no message, or only whitespace, falls back to the sentence', () => {
  expect(refusalMessage(new Error(), fallback)).toBe(fallback)
  expect(refusalMessage(new Error('   '), fallback)).toBe(fallback)
})

test('a rejected string is shown; anything else falls back', () => {
  expect(refusalMessage('Not allowed', fallback)).toBe('Not allowed')
  for (const raised of [undefined, null, '', '  ', 0, false, { code: 403 }]) {
    expect(refusalMessage(raised, fallback)).toBe(fallback)
  }
})

test('an Error whose message is not a string falls back, never throws', () => {
  const broken = [undefined, null, 42, { text: 'no' }]
  for (const message of broken) {
    const raised = Object.assign(new Error(), { message })
    expect(() => refusalMessage(raised, fallback)).not.toThrow()
    expect(refusalMessage(raised, fallback)).toBe(fallback)
  }
})

test("an error-like object keeps its own message (a GraphQL error, another realm's Error)", () => {
  expect(refusalMessage({ message: 'Permission denied' }, fallback)).toBe(
    'Permission denied'
  )
  expect(refusalMessage({ message: '   ' }, fallback)).toBe(fallback)
  expect(refusalMessage({ message: 403 }, fallback)).toBe(fallback)
})
