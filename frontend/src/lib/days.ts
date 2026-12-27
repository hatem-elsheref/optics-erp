/**
 * Bare dates (`2026-12-27`) as the calendar grid holds them. The grid works in the browser's local days; a bare date
 * maps to the same calendar day there and back, so a time zone never moves it a day.
 */
export function toLocalDay(date: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined
}

export function fromLocalDay(date: Date | undefined): string {
  if (!date) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The first and last day of the month holding `date` (bare dates). */
export function monthOf(date: string, shift = 0): { from: string; to: string } {
  const [year, month] = date.split('-').map(Number) as [number, number]
  const first = new Date(year, month - 1 + shift, 1)
  const last = new Date(year, month + shift, 0)
  return { from: fromLocalDay(first), to: fromLocalDay(last) }
}

/** The calendar's limits from bare `min` / `max` dates. */
export function dayLimits(min?: string, max?: string) {
  const before = min ? toLocalDay(min) : undefined
  const after = max ? toLocalDay(max) : undefined
  return {
    disabled: [...(before ? [{ before }] : []), ...(after ? [{ after }] : [])],
    startMonth: before,
    endMonth: after,
  }
}
