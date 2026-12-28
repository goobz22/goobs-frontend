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
  if (!value) return null
  if (typeof value === 'number' || value instanceof Date) return new Date(value)
  const text = String(value)
  return parseDateInput(text) ?? new Date(text)
}

/**
 * The picked date as the row stores it. A row that holds a plain day keeps
 * one: its midnight as an ISO instant is the day before east of Greenwich.
 */
export function writeStoredDate(date: Date | null, stored: unknown): string {
  if (!date) return ''
  return typeof stored === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(stored)
    ? formatDateForInput(date)
    : date.toISOString()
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
