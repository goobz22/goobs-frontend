'use client'

import { useRef, useState, type KeyboardEvent } from 'react'

/** The latest date a date input takes: without it the year accepts six digits. */
export const DATE_INPUT_MAX = '9999-12-31'

/**
 * A stored date as the text a native date input takes, '' for none or for a
 * date that is not one. The year always has four digits: the browser drops
 * the whole value when it is given "2-12-10".
 */
export function formatDateForInput(date: Date | null | undefined): string {
  if (!date) return ''
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return ''
  const year = String(d.getFullYear()).padStart(4, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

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

/**
 * A date a row holds: a date, a timestamp or text. The text "2026-12-10" is
 * that day where the person is: read by `new Date` it is midnight UTC, the day
 * before west of Greenwich.
 */
export function readStoredDate(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value === 'number' || value instanceof Date) return new Date(value)
  const text = String(value)
  return parseDateInput(text) ?? new Date(text)
}

/**
 * The picked date as the row stores it. A row that held a plain day before
 * the edit (`stored`) gets one: the instant of its midnight is the day before
 * east of Greenwich. Any other row, an empty one too, gets an instant.
 */
export function writeStoredDate(date: Date | null, stored: unknown): string {
  if (!date) return ''
  return /^\d{4}-\d{2}-\d{2}$/.test(String(stored))
    ? formatDateForInput(date)
    : date.toISOString()
}

/** A month a row holds as "MM/YY" or "MM/YYYY", or as any stored date. */
export function readStoredMonth(value: unknown): Date | null {
  const [, month, year] =
    /^(\d{1,2})\/(\d{2}|\d{4})$/.exec(String(value ?? '').trim()) ?? []
  if (!month || !year) {
    const date = readStoredDate(value)
    if (!date || Number.isNaN(date.getTime())) return null
    // An instant at midnight UTC is that day's date, not a moment: west of
    // Greenwich its local month can be the one before.
    const utcDay =
      !/^\d{4}-\d{2}-\d{2}$/.test(String(value)) &&
      date.getTime() % 86_400_000 === 0
    return utcDay
      ? new Date(date.getUTCFullYear(), date.getUTCMonth(), 1)
      : date
  }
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

/**
 * The text of one native date input. A year that is still being typed stays
 * in the input and is not reported; the finished date is. Leaving the input
 * with an unfinished year shows the stored date again, and so does Enter,
 * which then saves nothing: a form or a table cell never saves the stored date
 * while the input shows another.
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
    leave: () => setDraft(null),
    keyDown: (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || draft === null) return
      event.preventDefault()
      event.stopPropagation()
      setDraft(null)
    },
  }
}
