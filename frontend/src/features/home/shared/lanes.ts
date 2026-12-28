/**
 * Today's events laid on a time axis, as pure data: which lane each falls in, where on the axis (0–1), the hour ticks,
 * and runs of failed sign-ins on one account told as one callout. Times are Cairo wall minutes since midnight.
 */
import { cairoMinutes } from '@/lib/time'

import type { DayEvent } from '../api'

export type LaneId = 'auth' | 'failed' | 'admin'
export const LANES: readonly LaneId[] = ['auth', 'failed', 'admin']

export const laneOf = (event: string): LaneId =>
  event === 'auth.login_failed' ? 'failed' : event.startsWith('auth.') ? 'auth' : 'admin'

/** Failed attempts on one account no more than this many minutes apart are one run. */
export const RUN_GAP_MINUTES = 10

export type FailedRun = { subject: string; count: number; from: string; to: string; ids: string[] }

/** Back-to-back failed sign-ins on the same account (two or more), the longest first. */
export function failedRuns(events: DayEvent[]): FailedRun[] {
  const failed = events
    .filter((event) => event.event === 'auth.login_failed')
    .sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at))
  const open = new Map<string, FailedRun & { last: number }>()
  const runs: FailedRun[] = []
  const close = (run: FailedRun & { last: number }) => {
    if (run.count >= 2) runs.push({ subject: run.subject, count: run.count, from: run.from, to: run.to, ids: run.ids })
  }
  for (const event of failed) {
    const subject = event.subject_label ?? ''
    const at = Date.parse(event.occurred_at)
    const run = open.get(subject)
    if (run && at - run.last <= RUN_GAP_MINUTES * 60_000) {
      run.count += 1
      run.to = event.occurred_at
      run.last = at
      run.ids.push(event.id)
    } else {
      if (run) close(run)
      open.set(subject, {
        subject,
        count: 1,
        from: event.occurred_at,
        to: event.occurred_at,
        last: at,
        ids: [event.id],
      })
    }
  }
  open.forEach(close)
  return runs.sort((a, b) => b.count - a.count || Date.parse(b.to) - Date.parse(a.to))
}

export type Mark = { event: DayEvent; at: number; pos: number }
export type Cluster = { run: FailedRun; start: number; end: number }
export type Lane = { id: LaneId; count: number; marks: Mark[]; clusters: Cluster[] }
export type Tick = { hour: number; pos: number }

export type Timeline = {
  /** Axis ends in Cairo minutes: from a whole hour at or before the first event, to the next whole hour after now. */
  start: number
  end: number
  now: number
  nowPos: number
  ticks: Tick[]
  lanes: Lane[]
}

/** The axis is at least this long, so one early event does not fill the whole width. */
const MIN_SPAN = 120

/**
 * `events` newest first, as the server sends them (at most 300). `firstAt` is where the axis starts, unless the list
 * was cut short: then it starts at the oldest event shown, so an empty stretch never reads as a quiet morning.
 */
export function buildTimeline(events: DayEvent[], now: Date | number, firstAt?: string | null): Timeline {
  const nowMin = cairoMinutes(now)
  const times = events.map((event) => cairoMinutes(event.occurred_at))
  const earliest = Math.min(nowMin, ...times, firstAt ? cairoMinutes(firstAt) : nowMin)
  let start = Math.floor(earliest / 60) * 60
  let end = Math.min(24 * 60, (Math.floor(nowMin / 60) + 1) * 60)
  if (end - start < MIN_SPAN) start = Math.max(0, end - MIN_SPAN)
  if (end - start < MIN_SPAN) end = Math.min(24 * 60, start + MIN_SPAN)
  const span = end - start
  const pos = (minutes: number) => Math.min(1, Math.max(0, (minutes - start) / span))

  const hours = span / 60
  const step = hours > 14 ? 3 : hours > 8 ? 2 : 1
  const ticks: Tick[] = []
  for (let minute = start; minute <= end; minute += step * 60) ticks.push({ hour: minute / 60, pos: pos(minute) })

  const runs = failedRuns(events)
  const lanes: Lane[] = LANES.map((id) => ({ id, count: 0, marks: [], clusters: [] }))
  events.forEach((event, index) => {
    const lane = lanes[LANES.indexOf(laneOf(event.event))]!
    lane.count += 1
    lane.marks.push({ event, at: times[index]!, pos: pos(times[index]!) })
  })
  for (const lane of lanes) lane.marks.sort((a, b) => a.at - b.at)
  lanes[1]!.clusters = runs.map((run) => ({
    run,
    start: pos(cairoMinutes(run.from)),
    end: pos(cairoMinutes(run.to)),
  }))

  return { start, end, now: nowMin, nowPos: pos(nowMin), ticks, lanes }
}

/** For the phone: the events by Cairo hour, the latest hour first. */
export function byHour(events: DayEvent[]): { hour: number; events: DayEvent[] }[] {
  const groups = new Map<number, DayEvent[]>()
  for (const event of events) {
    const hour = Math.floor(cairoMinutes(event.occurred_at) / 60)
    groups.set(hour, [...(groups.get(hour) ?? []), event])
  }
  return [...groups.entries()].sort((a, b) => b[0] - a[0]).map(([hour, list]) => ({ hour, events: list }))
}
