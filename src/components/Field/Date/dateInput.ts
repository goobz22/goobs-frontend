'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import { formatDateForInput } from './formatDateForInput'

export { formatDateForInput }

/** The latest date a date input takes: without it the year accepts six digits. */
export const DATE_INPUT_MAX = '9999-12-31'

/**
 * What a date input's text means: a date, `null` for an empty input, or
 * `undefined` while the year is still being typed. A browser reports every
 * digit of a typed year as a date of its own ("0002", "0020", "0202", then
 * "2026"), and only the last one is the date the person means.
 */
export function parseDateInput(text: string): Date | null | undefined {
  if (!text) return null
  if (Number.parseInt(text, 10) < 1000) return undefined
  const date = new Date(`${text}T00:00:00`)
  return Number.isNaN(date.getTime()) ? undefined : date
}

const PLAIN_DAY = /^\d{4}-\d{2}-\d{2}$/
const TIMESTAMP = /^-?\d{9,}$/

/**
 * A date a row or a form holds: a date, a timestamp or text. The text
 * "2026-12-10" is that day where the person is: `new Date` reads it as midnight
 * UTC, the day before west of Greenwich. Anything else is the moment it is,
 * a timestamp's digits too.
 */
export function readStoredDate(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') return null
  if (value instanceof Date) return value
  if (typeof value === 'number') return new Date(value)
  const text = String(value)
  if (TIMESTAMP.test(text)) return new Date(Number(text))
  return new Date(PLAIN_DAY.test(text) ? `${text}T00:00:00` : text)
}

/** A stored date whose midnight UTC, if it is one, names a day and no moment. */
export function readStoredDay(value: string | Date): Date | null {
  if (value instanceof Date && Number.isNaN(value.getTime())) return null
  const text = value instanceof Date ? value.toISOString() : value
  return readStoredDate(text.replace(/T00:00(:00(\.0+)?)?Z$/, ''))
}

/**
 * The picked date as the row stores it: a plain day where the row held text
 * with no time in it (`stored`), else the instant of the day's midnight.
 */
export function writeStoredDate(date: Date | null, stored: unknown): string {
  if (!date) return ''
  return typeof stored === 'string' &&
    stored &&
    !/\d:\d/.test(stored) &&
    !TIMESTAMP.test(stored)
    ? formatDateForInput(date)
    : date.toISOString()
}

/**
 * A month a row holds: "MM/YY" or "MM/YYYY", with another separator or none,
 * "YYYY-MM", with or without a day, or a moment in it.
 */
export function readStoredMonth(value: unknown): Date | null {
  const held = String(value ?? '').trim()
  if (value instanceof Date || /^\d{4}-\d{2}-\d{2}T/.test(held)) {
    const date = readStoredDay(value instanceof Date ? value : held)
    return date && !Number.isNaN(date.getTime()) ? date : null
  }
  const [, longYear, longMonth] =
    /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/.exec(held) ?? []
  if (longYear) return new Date(Number(longYear), Number(longMonth) - 1, 1)
  const [, month, year] =
    /^(0?[1-9]|1[0-2])[/. -](\d{2}|\d{4})$/.exec(held) ??
    /^(0[1-9]|1[0-2])(\d{2}|\d{4})$/.exec(held) ??
    []
  if (!month || !year) return null
  const short = Number(year)
  const full = year.length === 4 ? short : short + (short < 50 ? 2000 : 1900)
  return new Date(full, Number(month) - 1, 1)
}

/**
 * The picked month as a row stores it: "MM/YY", or "MM/YYYY" for a year that
 * two digits would read back as another century.
 */
export function writeStoredMonth(date: Date | null): string {
  if (!date) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `${month}/${year >= 1950 && year < 2050 ? String(year).slice(-2) : year}`
}

/** The date a typed year of two digits means: "0026-12-10" is in 2026. */
function shortYearDate(text: string): Date | undefined {
  const [, year, rest] = /^00(\d\d)(-\d\d-\d\d)$/.exec(text) ?? []
  const short = Number(year)
  // 19 and 20 are how a year of four digits starts.
  if (!rest || short < 10 || short === 19 || short === 20) return undefined
  return parseDateInput(`${short < 50 ? 20 : 19}${year}${rest}`) ?? undefined
}

/**
 * The text of one native date input. A year that is still being typed stays
 * in the input and is not reported; the finished date is.
 *
 * Leaving the input settles it: a year of two digits is the year it means, and
 * an unfinished year shows the stored date again. Enter does the same and saves
 * nothing: a form or a table cell never saves the stored date while the input
 * shows another.
 */
export function useDateInputText(
  value: Date | null | undefined,
  report: (date: Date | null) => void
) {
  const stored = formatDateForInput(value)
  const [draft, setDraft] = useState<string | null>(null)
  const [draftFor, setDraftFor] = useState(stored)
  if (draftFor !== stored) {
    setDraftFor(stored)
    setDraft(null)
  }
  const text = draft ?? stored
  // One keystroke reaches the field twice, through its own `input` listener
  // and through React's `onChange`, both holding the same browser event: the
  // second is dropped, so a host hears of a date once.
  const handled = useRef<Event | null>(null)
  const leave = () => {
    if (draft === null) return
    setDraft(null)
    const date = parseDateInput(draft) ?? shortYearDate(draft)
    if (date) report(date)
  }
  return {
    text,
    change: (next: string, event: Event) => {
      if (next === text || event === handled.current) return
      handled.current = event
      const date = parseDateInput(next)
      if (date === undefined) {
        setDraft(next)
        return
      }
      setDraft(null)
      report(date)
    },
    leave,
    keyDown: (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || draft === null) return
      event.preventDefault()
      event.stopPropagation()
      leave()
    },
  }
}
