/**
 * What the dashboard says, gathered once for the written layouts (Brief, the Timeline's headline, the Launcher's
 * "needs you"). Only what the server sent: a block that is missing stays missing (`null`), never a zero.
 */
import type { Dashboard, DayEvent } from '../api'
import { attentionOf } from './attention'
import { failedRuns, laneOf, type FailedRun } from './lanes'

export type DayFacts = {
  count: number
  truncated: boolean
  firstAt: string | null
  signIns: number
  failed: number
  /** Distinct people who signed in today, in the order they first did. */
  people: string[]
  /** Changes that are not sign-ins (users, roles, branches, the shop). */
  admin: DayEvent[]
  last: DayEvent | null
}

export type Facts = {
  shop: string
  day: DayFacts | null
  failed24h: number | null
  failedRun: FailedRun | null
  requests: { count: number; names: string[] } | null
  unassigned: { count: number; names: string[]; firstId: string | null } | null
  /** Variants running low in the current branch. */
  lowStock: number | null
  /** Transfers on their way to the current branch. */
  transfersIn: number | null
  trialDays: number | null
  usersNear: { active: number; max: number } | null
  branchesFull: { active: number; max: number } | null
}

/** The person an event is about, as a name: the account for sign-ins, else whoever did it. */
export const whoOf = (event: DayEvent): string | null =>
  event.event.startsWith('auth.') ? (event.subject_label ?? event.actor?.name ?? null) : (event.actor?.name ?? null)

function dayFacts(data: Dashboard): DayFacts | null {
  const today = data.today
  if (!today) return null
  const events = today.events
  const signIns = events.filter((event) => event.event === 'auth.login')
  const people: string[] = []
  for (const event of [...signIns].reverse()) {
    const name = whoOf(event)
    if (name && !people.includes(name)) people.push(name)
  }
  return {
    count: events.length,
    truncated: today.truncated,
    firstAt: today.first_event_at,
    signIns: signIns.length,
    failed: events.filter((event) => event.event === 'auth.login_failed').length,
    people,
    admin: events.filter((event) => laneOf(event.event) === 'admin'),
    last: events[0] ?? null,
  }
}

export function factsOf(data: Dashboard): Facts {
  const failed = attentionOf(data.attention, 'failed_logins')
  const requests = attentionOf(data.attention, 'password_reset_requests')
  const homeless = attentionOf(data.attention, 'users_without_branch')
  const trial = attentionOf(data.attention, 'trial_ending')
  const usersNear = attentionOf(data.attention, 'limit_users_near')
  const branchesFull = attentionOf(data.attention, 'limit_branches_reached')
  const requestCount = data.password_requests?.count ?? requests?.params.count ?? 0
  const unassignedCount = homeless?.params.count ?? data.unassigned_users?.length ?? 0

  return {
    shop: data.tenant.name,
    day: dayFacts(data),
    failed24h: failed ? (failed.params.count ?? 0) : null,
    failedRun: (failed && data.today && failedRuns(data.today.events)[0]) || null,
    requests:
      requestCount > 0
        ? { count: requestCount, names: data.password_requests?.items.map((item) => item.user.name) ?? [] }
        : null,
    unassigned:
      unassignedCount > 0
        ? {
            count: unassignedCount,
            names: data.unassigned_users?.map((user) => user.name) ?? [],
            firstId: data.unassigned_users?.[0]?.id ?? null,
          }
        : null,
    lowStock: attentionOf(data.attention, 'low_stock')?.params.count ?? null,
    transfersIn: attentionOf(data.attention, 'transfers_incoming')?.params.count ?? null,
    trialDays: trial ? (trial.params.days ?? 0) : null,
    usersNear: usersNear ? { active: usersNear.params.active ?? 0, max: usersNear.params.max ?? 0 } : null,
    branchesFull: branchesFull ? { active: branchesFull.params.active ?? 0, max: branchesFull.params.max ?? 0 } : null,
  }
}
