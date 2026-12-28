import { http, HttpResponse } from 'msw'

import type { Dashboard, DayEvent } from '@/features/home/api'

import { maadi, nasrCity } from './me'
import { server, url } from './server'

/** 11:40 in Cairo on Monday 28 December 2026: the moment the home fixtures are written for. */
export const NOW = new Date('2026-12-28T09:40:00Z')

let next = 0
/** One of today's events, in UTC as the server sends them. `at` is Cairo wall time, "HH:mm". */
export function dayEvent(at: string, event: string, over: Partial<DayEvent> = {}): DayEvent {
  const [hours, minutes] = at.split(':').map(Number) as [number, number]
  const utc = new Date(Date.UTC(2026, 11, 28, hours - 2, minutes))
  next += 1
  return {
    id: `01JEVENT${String(next).padStart(4, '0')}`,
    event,
    occurred_at: utc.toISOString().replace('.000Z', '+00:00'),
    actor: { id: '01JUSERMONA', name: 'منى عادل' },
    subject_label: 'منى عادل',
    subject_type: 'user',
    subject_id: '01JUSERMONA',
    branch_id: maadi.id,
    ...over,
  }
}

const sara = { actor: null, subject_label: 'سارة حسن', subject_id: '01JUSERSARA' }

/** Today, newest first: sign-ins, three failed attempts in a row on Sara's account, admin changes. */
export const dayEvents = (): DayEvent[] =>
  [
    dayEvent('09:02', 'auth.login', { actor: { id: '01JUSEROWNER', name: 'أحمد سامي' }, subject_label: 'أحمد سامي' }),
    dayEvent('09:15', 'auth.login'),
    dayEvent('09:31', 'auth.login', { actor: { id: '01JUSERKARIM', name: 'كريم فتحي' }, subject_label: 'كريم فتحي' }),
    dayEvent('09:48', 'auth.login_failed', sara),
    dayEvent('09:50', 'auth.login_failed', sara),
    dayEvent('09:51', 'auth.login_failed', sara),
    dayEvent('10:05', 'user.created', { actor: { id: '01JUSEROWNER', name: 'أحمد سامي' }, subject_label: 'يوسف علي' }),
    dayEvent('10:20', 'user.updated', { actor: { id: '01JUSEROWNER', name: 'أحمد سامي' }, subject_label: 'منى عادل' }),
    dayEvent('11:10', 'auth.login_failed', { actor: null, subject_label: 'admin', subject_id: null }),
    dayEvent('11:36', 'auth.login', { actor: { id: '01JUSEROWNER', name: 'أحمد سامي' }, subject_label: 'أحمد سامي' }),
  ].reverse()

/** Everything the owner sees on a busy morning. */
export function fullDashboard(): Dashboard {
  const events = dayEvents()
  return {
    tenant: { name: 'بصريات النور', status: 'trial', trial_ends_at: '2027-01-11T10:00:00+00:00' },
    staff: { active: 6, max: 10 },
    branches: { active: 1, max: 3 },
    activity: { today: events.length, failed_logins_24h: 4, latest: [] },
    attention: [
      { code: 'trial_ending', params: { days: 14 } },
      { code: 'failed_logins', params: { count: 4 } },
      { code: 'users_without_branch', params: { count: 1 } },
      { code: 'password_reset_requests', params: { count: 2 } },
    ],
    today: { first_event_at: events.at(-1)!.occurred_at, events, truncated: false },
    branches_today: [
      {
        id: maadi.id,
        name: maadi.name,
        code: maadi.code,
        is_active: true,
        staff: [
          staff('01JUSEROWNER', 'أحمد سامي', 'المالك', '07:02', 0),
          staff('01JUSERMONA', 'منى عادل', 'بائعة', '07:15', 0),
          staff('01JUSERKARIM', 'كريم فتحي', 'فني معمل', '07:31', 0),
          staff('01JUSERSARA', 'سارة حسن', 'كاشير', null, 3),
          staff('01JUSERHODA', 'هدى محمود', 'بائعة', null, 0),
        ],
        hours: [
          { hour: 9, events: 6, failed: 3 },
          { hour: 10, events: 2, failed: 0 },
          { hour: 11, events: 2, failed: 1 },
        ],
        attention: [
          { code: 'failed_logins', params: { count: 4 } },
          { code: 'password_reset_requests', params: { count: 2 } },
        ],
      },
    ],
    unassigned_users: [{ id: '01JUSERYOUSSEF', name: 'يوسف علي', created_at: '2026-12-28T08:05:00+00:00' }],
    password_requests: {
      count: 2,
      items: [
        { id: '01JREQ1', user: { id: '01JUSERSARA', name: 'سارة حسن' }, created_at: '2026-12-28T08:00:00+00:00' },
        { id: '01JREQ2', user: { id: '01JUSERHODA', name: 'هدى محمود' }, created_at: '2026-12-28T07:40:00+00:00' },
      ],
    },
  }
}

function staff(id: string, name: string, role: string, firstUtc: string | null, failed: number) {
  const at = firstUtc ? `2026-12-28T${firstUtc}:00+00:00` : null
  return {
    id,
    name,
    role: { id: `${id}-role`, slug: `${id}-role`, name: role },
    first_login_at: at,
    last_login_at: at,
    failed_logins_today: failed,
  }
}

/** The same shop for someone who may see none of the optional blocks. */
export const bareDashboard = (): Dashboard => ({ tenant: fullDashboard().tenant, attention: [] })

/** A brand-new shop: every block there, nothing in them yet. */
export function emptyDashboard(): Dashboard {
  return {
    tenant: { name: 'بصريات النور', status: 'active', trial_ends_at: null },
    staff: { active: 1, max: 10 },
    branches: { active: 1, max: 3 },
    activity: { today: 0, failed_logins_24h: 0, latest: [] },
    attention: [],
    today: { first_event_at: null, events: [], truncated: false },
    branches_today: [
      { id: maadi.id, name: maadi.name, code: maadi.code, is_active: true, staff: [], hours: [], attention: [] },
    ],
    unassigned_users: [],
    password_requests: { count: 0, items: [] },
  }
}

/** A second branch, switched off, for the layouts that draw several. */
export const secondBranch = (): NonNullable<Dashboard['branches_today']>[number] => ({
  id: nasrCity.id,
  name: nasrCity.name,
  code: nasrCity.code,
  is_active: false,
  staff: [],
  hours: [],
  attention: [],
})

export const serveDashboard = (data: Dashboard) =>
  server.use(http.get(url('/api/dashboard'), () => HttpResponse.json({ data })))
