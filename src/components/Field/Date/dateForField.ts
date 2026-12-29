import { useState } from 'react'
import { firstFormFor } from '../../Form/schema'
import { formatDateForInput } from './formatDateForInput'
import { isMidnightUtc, writeStoredDate } from './dateInput'

/**
 * The picked date as a form stores it for `name`: the way the field held it
 * (`held`: text, or a day kept as a date at midnight UTC), else as a date, else
 * as the text of its day or its instant, whichever the schema takes first. A
 * cleared date is what the schema takes for nothing.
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
    typeof held === 'string' && held
      ? [text, date, day]
      : held instanceof Date && isMidnightUtc(held)
        ? [new Date(text), day]
        : [date, day, text]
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
