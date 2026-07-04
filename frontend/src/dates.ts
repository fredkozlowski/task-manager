// Due dates are calendar dates, transported as "yyyy-MM-dd" strings. We never call
// `new Date(dateString)` on them — that parses as UTC midnight and drifts across
// timezones. All comparison and formatting is done on the string itself.

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

/** Today's local calendar date as "yyyy-MM-dd" (from the local clock, no UTC shift). */
export function todayString(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * A task is overdue when it is still incomplete and its due date is strictly before
 * today. "yyyy-MM-dd" strings sort lexicographically the same as by calendar date,
 * so a plain string comparison is correct and timezone-proof.
 */
export function isOverdue(dueDate: string | null, isCompleted: boolean): boolean {
  if (isCompleted || dueDate === null) return false
  return dueDate < todayString()
}

/** Formats "2026-07-04" as "Jul 4, 2026" without ever constructing a Date. */
export function formatDueDate(dueDate: string): string {
  const [year, month, day] = dueDate.split('-')
  const monthName = MONTHS[Number(month) - 1] ?? month
  return `${monthName} ${Number(day)}, ${year}`
}
