import { cairoHour } from '@/lib/time'

export type DayPart = 'morning' | 'afternoon' | 'evening'

/** The part of the day in Cairo: morning from 5, afternoon from noon, evening from 5 pm through the night. */
export function dayPart(now = new Date()): DayPart {
  const hour = cairoHour(now)
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  return 'evening'
}

/** "Mona" from "Mona Saeed": a greeting uses the first name only. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name
