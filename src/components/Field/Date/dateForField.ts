import { valueForField } from '../../Form/schema'
import { formatDateForInput } from './formatDateForInput'
import { writeStoredDate } from './dateInput'

/**
 * The picked date as a form stores it for `name`: a date where the schema takes
 * one, else text, in the form the field held before (`stored`) or as its day. A
 * cleared date is what the schema takes for nothing: null, '' or undefined.
 */
export function dateForField(
  schema: unknown,
  name: string,
  date: Date | null,
  stored: unknown
): unknown {
  if (!date) return valueForField(schema, name, date, ['', undefined])
  const day = formatDateForInput(date)
  const asStored = writeStoredDate(date, stored)
  return valueForField(
    schema,
    name,
    date,
    stored ? [asStored, day] : [day, asStored]
  )
}
