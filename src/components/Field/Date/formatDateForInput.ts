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
