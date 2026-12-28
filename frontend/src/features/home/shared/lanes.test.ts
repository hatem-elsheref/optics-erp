import { describe, expect, it } from 'vitest'

import { dayEvent, dayEvents, NOW } from '@/test/dashboard'

import { buildTimeline, byHour, failedRuns, laneOf } from './lanes'

describe('timeline lanes', () => {
  it('puts sign-ins, failed attempts and admin changes in their lanes', () => {
    expect(
      ['auth.login', 'auth.password_changed', 'auth.login_failed', 'user.created', 'tenant.limits_changed'].map(laneOf),
    ).toEqual(['auth', 'auth', 'failed', 'admin', 'admin'])
  })

  it('lays the day from the hour of its first event to the next hour after now, oldest first in each lane', () => {
    const events = dayEvents()
    const timeline = buildTimeline(events, NOW, events.at(-1)!.occurred_at)
    expect([timeline.start, timeline.end]).toEqual([9 * 60, 12 * 60])
    expect(timeline.ticks.map((tick) => tick.hour)).toEqual([9, 10, 11, 12])
    expect(timeline.nowPos).toBeCloseTo((11 * 60 + 40 - 540) / 180)
    expect(timeline.lanes.map((lane) => [lane.id, lane.count])).toEqual([
      ['auth', 4],
      ['failed', 4],
      ['admin', 2],
    ])
    const auth = timeline.lanes[0]!.marks
    expect(auth[0]!.pos).toBeCloseTo(2 / 180)
    expect(auth.map((mark) => mark.at)).toEqual([...auth.map((mark) => mark.at)].sort((a, b) => a - b))
  })

  it('tells back-to-back failed attempts on one account as one cluster', () => {
    const timeline = buildTimeline(dayEvents(), NOW)
    const [cluster, ...rest] = timeline.lanes[1]!.clusters
    expect(rest).toEqual([])
    expect(cluster!.run).toMatchObject({ subject: 'سارة حسن', count: 3 })
    expect(cluster!.start).toBeLessThan(cluster!.end)
  })

  it('does not join attempts on different accounts or far apart', () => {
    const runs = failedRuns([
      dayEvent('10:30', 'auth.login_failed', { subject_label: 'a' }),
      dayEvent('10:12', 'auth.login_failed', { subject_label: 'a' }),
      dayEvent('10:05', 'auth.login_failed', { subject_label: 'b' }),
      dayEvent('10:00', 'auth.login_failed', { subject_label: 'a' }),
    ])
    expect(runs).toEqual([])
  })

  it('keeps a sensible axis with no events or a single one', () => {
    const none = buildTimeline([], NOW)
    expect(none.end - none.start).toBe(120)
    expect(none.lanes.every((lane) => lane.marks.length === 0)).toBe(true)
    const one = buildTimeline([dayEvent('11:30', 'auth.login')], NOW)
    expect([one.start, one.end]).toEqual([10 * 60, 12 * 60])
    expect(one.lanes[0]!.marks[0]!.pos).toBeCloseTo(90 / 120)
  })

  it('handles a full day of 300 events, spacing the hour ticks out', () => {
    const events = Array.from({ length: 300 }, (_, index) => {
      const minutes = 6 * 60 + index * 2
      const at = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
      return dayEvent(at, index % 7 === 0 ? 'auth.login_failed' : 'auth.login', { subject_label: `p${index % 9}` })
    }).reverse()
    const late = new Date('2026-12-28T15:59:00Z') // 17:59 in Cairo
    const timeline = buildTimeline(events, late)
    expect(timeline.start).toBe(6 * 60)
    expect(timeline.lanes.reduce((sum, lane) => sum + lane.count, 0)).toBe(300)
    expect(timeline.ticks.map((tick) => tick.hour)).toEqual([6, 8, 10, 12, 14, 16, 18])
    expect(timeline.lanes.flatMap((lane) => lane.marks).every((mark) => mark.pos >= 0 && mark.pos <= 1)).toBe(true)
  })

  it('groups the day by hour for the phone, the latest hour first', () => {
    expect(byHour(dayEvents()).map((group) => [group.hour, group.events.length])).toEqual([
      [11, 2],
      [10, 2],
      [9, 6],
    ])
  })
})
