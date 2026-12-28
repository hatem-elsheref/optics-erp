/** Times as the shops read them: in Cairo, whatever the computer is set to, with Latin digits. */
import { periodOf } from './clock'

const CAIRO = 'Africa/Cairo'

const locale = (language: string) => (language === 'ar' ? 'ar-EG-u-nu-latn' : 'en')

/** "5 minutes ago", in the page's language. */
export function ago(iso: string, language: string, now = Date.now()): string {
  const seconds = Math.round((Date.parse(iso) - now) / 1000)
  const format = new Intl.RelativeTimeFormat(locale(language), { numeric: 'auto' })
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 30],
    ['month', 12],
  ]
  let value = seconds
  for (const [unit, size] of steps) {
    if (Math.abs(value) < size) return format.format(value, unit)
    value = Math.round(value / size)
  }
  return format.format(value, 'year')
}

/** The hour of the day in Cairo, 0–23. */
export const cairoHour = (now = new Date()) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone: CAIRO, hour: 'numeric', hourCycle: 'h23' }).format(now))

/** Today in Cairo as a bare date (`2026-12-27`), the form the audit filters take. */
export const cairoToday = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: CAIRO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

/** "Sunday 27 December": a day in words, in Cairo. */
export const cairoDay = (language: string, date: Date | string = new Date(), withYear = false) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: CAIRO,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: withYear ? 'numeric' : undefined,
  }).format(typeof date === 'string' ? new Date(date) : date)

/** A moment in full ("27 Dec 2026, 14:05"), in Cairo. */
export const occurredAtCairo = (iso: string, language: string) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: CAIRO,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))

/** Whether a moment has passed. */
export const isPast = (iso: string, now = Date.now()) => Date.parse(iso) <= now

/** A bare date (`2026-12-27`) moved by whole days; calendar arithmetic, no time zone involved. */
export function shiftDay(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** "27 December" for a bare date, with the year only when it is not this year in Cairo. */
export function dayLabel(language: string, date: string, now = new Date()): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: String(year) === cairoToday(now).slice(0, 4) ? undefined : 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/** Milliseconds until a moment; negative once it has passed. */
export const msUntil = (iso: string, now = Date.now()) => Date.parse(iso) - now

/** "9:02 ص" / "9:02 AM": a moment's time of day in Cairo, 12-hour, Latin digits. */
export const cairoClock = (iso: string, language: string) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
    timeZone: CAIRO,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso))

/** "9 ص" / "9 AM": an hour of the Cairo day (0–23) as an axis label. */
export const hourLabel = (hour: number, language: string) => {
  const h = ((hour % 24) + 24) % 24
  const twelve = h % 12 === 0 ? 12 : h % 12
  return `${twelve} ${periodOf(h, language)}`
}

/** Minutes since midnight in Cairo for a moment (0–1439). */
export function cairoMinutes(at: string | number | Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CAIRO,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date(at))
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return value('hour') * 60 + value('minute')
}
