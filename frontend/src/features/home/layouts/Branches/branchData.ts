import { cairoHour } from '@/lib/time'

import type { BranchToday, StaffToday as Person } from '../../api'

/** Bars shown at least, so a branch with one busy hour still reads as a day. */
const MIN_BARS = 6

export type Bar = { hour: number; events: number; failed: number }

/** Every hour from the first with events (or six before now) to the current hour, the quiet ones at zero. */
export function barsOf(hours: BranchToday['hours'], now = new Date()): Bar[] {
  const current = cairoHour(now)
  const first = Math.max(0, Math.min(current - (MIN_BARS - 1), ...hours.map((hour) => hour.hour)))
  const byHour = new Map(hours.map((hour) => [hour.hour, hour]))
  const bars: Bar[] = []
  for (let hour = first; hour <= current; hour++) bars.push(byHour.get(hour) ?? { hour, events: 0, failed: 0 })
  return bars
}

const rank = (person: Person) => (person.first_login_at ? 0 : person.failed_logins_today > 0 ? 1 : 2)

/** Who came in first, then whose attempts failed, then who has not signed in yet. */
export const sortStaff = (staff: Person[]) =>
  [...staff].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.first_login_at ?? '').localeCompare(b.first_login_at ?? '') ||
      a.name.localeCompare(b.name),
  )
