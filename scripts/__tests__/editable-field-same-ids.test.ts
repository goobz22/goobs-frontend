/**
 * sameIds decides whether a topic or article id list changed (the field's
 * props basis, and the topic history entry), so it must compare the lists as
 * multisets: same ids, same number of times, any order.
 */
import { expect, test } from 'bun:test'
import { sameIds } from '../../src/components/ProjectBoard/forms/ShowTask/useEditableField'

test('the same ids in any order are the same list', () => {
  expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(true)
  expect(sameIds([], [])).toBe(true)
})

test('a duplicate is not the same list as two different ids', () => {
  expect(sameIds(['a', 'b'], ['a', 'a'])).toBe(false)
  expect(sameIds(['a', 'a', 'b'], ['a', 'b', 'b'])).toBe(false)
  expect(sameIds(['a'], ['a', 'a'])).toBe(false)
})
