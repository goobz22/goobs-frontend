import { useState } from 'react'
import { firstFormFor } from '../../Form/schema'
import { formatDateForInput } from './formatDateForInput'
import { readStoredDate, writeStoredDate } from './dateInput'

/**
 * A date a form holds. Text is read as a stored date; a `Date` or a timestamp
 * is the moment it is, midnight UTC (6 PM in Chicago) included, since a form
 * can hold a time of day in it.
 */
export function readFieldDate(value: unknown): Date | null {
  if (value instanceof Date) return value
  return typeof value === 'number' ? new Date(value) : readStoredDate(value)
}

/**
 * The picked date as a form stores it for `name`: the way the field held it
 * (`held`) if that was text, else as a date, else as the text of its day or its
 * instant, whichever the schema takes first. A cleared date is what the schema
 * takes for nothing.
 */
export function dateForField(
  schema: unknown,
  name: string,
  date: Date | null,
  held: unknown
): unknown {
  if (!date) return firstFormFor(schema, name, [null, '', undefined])
  const day = formatDateForInput(date)
  const text = writeStoredDate(date, held)
  const forms =
    typeof held === 'string' && held ? [text, date, day] : [date, day, text]
  return firstFormFor(schema, name, forms) ?? date
}

/**
 * The last value a field held that was not empty: a date cleared and picked
 * again is stored as before it was cleared.
 */
export function useHeldDate(stored: unknown): unknown {
  const [held, setHeld] = useState(stored)
  const same =
    stored instanceof Date && held instanceof Date
      ? Object.is(stored.getTime(), held.getTime())
      : Object.is(stored, held)
  if (!stored || same) return held
  setHeld(stored)
  return stored
}
