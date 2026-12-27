/**
 * Times of day as the forms keep them: `HH:mm` on a 24-hour clock, Cairo wall time. Shown on a 12-hour clock with
 * ص / م in Arabic (AM / PM in English) unless a screen asks for 24 hours. Digits stay Latin, as everywhere.
 */
export type HourCycle = 12 | 24

const pad = (value: number) => String(value).padStart(2, '0')

/** Arabic-Indic and Persian digits to Latin, so "٢:٣٠" types as well as "2:30". */
const latinDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))

/**
 * Reads what was typed: `14:30`, `2:30 م`, `2:30pm`, `2.30 ص`, `1430`, `9`. Returns `HH:mm`, or null when it is not a
 * time. A 12-hour reading needs its period (ص/م, am/pm); without one the hour is taken as typed (0–23).
 */
export function parseTime(text: string): string | null {
  const clean = latinDigits(text).trim().toLowerCase()
  if (clean === '') return null
  const pm = /(م|مساء|pm|p\.m\.|p)$/.test(clean)
  const am = /(ص|صباحا|صباحًا|am|a\.m\.|a)$/.test(clean)
  const digits = clean.replace(/(مساء|صباحًا|صباحا|م|ص|p\.m\.|a\.m\.|pm|am|p|a)$/, '').trim()
  let hours: number
  let minutes: number
  const split = /^(\d{1,2})\s*[:.٫]\s*(\d{1,2})$/.exec(digits)
  if (split) {
    hours = Number(split[1])
    minutes = Number(split[2])
  } else if (/^\d{1,4}$/.test(digits)) {
    // "9" → 09:00, "930" → 09:30, "1430" → 14:30.
    if (digits.length <= 2) {
      hours = Number(digits)
      minutes = 0
    } else {
      hours = Number(digits.slice(0, -2))
      minutes = Number(digits.slice(-2))
    }
  } else return null
  if (minutes > 59) return null
  if (am || pm) {
    if (hours < 1 || hours > 12) return null
    hours = (hours % 12) + (pm ? 12 : 0)
  } else if (hours > 23) return null
  return `${pad(hours)}:${pad(minutes)}`
}

/** `HH:mm` → its parts. */
export function timeParts(value: string): { hours: number; minutes: number } | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  return { hours: Number(match[1]), minutes: Number(match[2]) }
}

/** The period word of an hour (0–23). */
export const periodOf = (hours: number, language: string) =>
  language === 'ar' ? (hours < 12 ? 'ص' : 'م') : hours < 12 ? 'AM' : 'PM'

/** `14:30` → "2:30 م" / "2:30 PM", or "14:30" on a 24-hour clock. */
export function formatTime(value: string, language: string, cycle: HourCycle = 12): string {
  const parts = timeParts(value)
  if (!parts) return ''
  if (cycle === 24) return `${pad(parts.hours)}:${pad(parts.minutes)}`
  const hour12 = parts.hours % 12 === 0 ? 12 : parts.hours % 12
  return `${hour12}:${pad(parts.minutes)} ${periodOf(parts.hours, language)}`
}

/** Builds `HH:mm` from a 12-hour hour (1–12), minutes and the period. */
export function fromTwelve(hour12: number, minutes: number, pm: boolean): string {
  return `${pad((hour12 % 12) + (pm ? 12 : 0))}:${pad(minutes)}`
}

/**
 * A Cairo wall time (`2026-12-27` + `14:30`) as an instant (ISO 8601 with its UTC offset), whatever the computer's
 * zone: what the API takes for a moment.
 */
export function cairoInstant(date: string, time: string): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const { hours, minutes } = timeParts(time) ?? { hours: 0, minutes: 0 }
  const guess = Date.UTC(year, month - 1, day, hours, minutes)
  // Cairo's offset at that moment (it has had summer time), read from Intl.
  const offset = (at: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(at))
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value)
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute')) - at
  }
  const instant = guess - offset(guess - offset(guess))
  const minutesAhead = Math.round(offset(instant) / 60_000)
  const sign = minutesAhead >= 0 ? '+' : '-'
  const abs = Math.abs(minutesAhead)
  const local = new Date(instant + minutesAhead * 60_000).toISOString().slice(0, 16)
  return `${local}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

/** An instant as its Cairo date and time (`{ date: '2026-12-27', time: '14:30' }`). */
export function cairoWallTime(iso: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}
