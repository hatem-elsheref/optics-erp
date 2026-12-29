/**
 * Home's sentences, built from the dashboard's facts and i18n templates (plurals by `count`: Arabic zero, one, two,
 * few, many, other). Pure: a `Line` is a list of template keys with their values, rendered by `<Say>`. A fact the
 * server did not send makes no sentence. Templates may mark words with <b> (a name or figure), <w> (a warning) and
 * <a> (the figure that matters).
 */
import type { TFunction } from 'i18next'

import { eventName } from '@/lib/audit'
import { cairoClock, cairoToday } from '@/lib/time'

import type { AttentionCode, DayEvent } from '../api'
import type { DayPart } from '../greeting'
import { attentionRank } from './attention'
import type { Facts } from './facts'
import { whoOf } from './facts'

export type Phrase = { key: string; values?: Record<string, string | number> }
export type Line = {
  id: string
  phrases: Phrase[]
  link?: { to: string; label: string }
  tone?: 'warning' | 'neutral' | 'success'
}

export type Context = { t: TFunction; language: string; can: (permission: string) => boolean }

/** User text goes inside templates that are parsed for tags: it must not bring its own. */
export const clean = (text: string) => text.replace(/[<>]/g, '')

/** "Mona, Ahmed and 3 others", in the page's language. */
export function namesOf(names: string[], total: number, { t, language }: Context, max = 2): string {
  const shown = names.slice(0, max).map(clean)
  const rest = Math.max(0, total - shown.length)
  const items = rest > 0 ? [...shown, t('home.say.others' as never, { count: rest }) as string] : shown
  return new Intl.ListFormat(language === 'ar' ? 'ar' : 'en', { type: 'conjunction' }).format(items)
}

const time = (iso: string, { language }: Context) => cairoClock(iso, language)

/** The attention code each need line words: the lines follow Home's one order (`attentionRank`). */
const CODE_OF: Record<string, AttentionCode> = {
  lowStock: 'low_stock',
  transfersIn: 'transfers_incoming',
  failed: 'failed_logins',
  requests: 'password_reset_requests',
  unassigned: 'users_without_branch',
  trial: 'trial_ending',
  usersNear: 'limit_users_near',
  branchesFull: 'limit_branches_reached',
}

/** What needs the person, the day's work before admin and security (Home's one order). */
export function needLines(facts: Facts, context: Context): Line[] {
  return needLinesUnordered(facts, context).sort(
    (a, b) => attentionRank(CODE_OF[a.id]!) - attentionRank(CODE_OF[b.id]!),
  )
}

function needLinesUnordered(facts: Facts, context: Context): Line[] {
  const { can } = context
  const lines: Line[] = []
  if (facts.failed24h !== null && facts.failed24h > 0) {
    const phrases: Phrase[] = [{ key: 'home.say.failed', values: { count: facts.failed24h } }]
    const run = facts.failedRun
    if (run) {
      phrases.push({
        key: run.count >= facts.failed24h ? 'home.say.failedRunAll' : 'home.say.failedRun',
        values: {
          count: run.count,
          name: clean(run.subject),
          from: time(run.from, context),
          to: time(run.to, context),
        },
      })
    }
    const link = can('audit.view')
      ? { to: '/audit?event=auth.login_failed', label: 'home.say.reviewFailed' }
      : undefined
    lines.push({ id: 'failed', phrases, link, tone: 'warning' })
  }
  if (facts.requests) {
    const { count, names } = facts.requests
    lines.push({
      id: 'requests',
      phrases: [
        names.length > 0
          ? { key: 'home.say.requests', values: { count, names: namesOf(names, count, context) } }
          : { key: 'home.say.requestsCount', values: { count } },
      ],
      link: can('users.manage') ? { to: '/users?view=requests', label: 'home.say.setPassword' } : undefined,
      tone: 'warning',
    })
  }
  if (facts.unassigned) {
    const { count, names, firstId } = facts.unassigned
    const one = count === 1 && firstId !== null
    lines.push({
      id: 'unassigned',
      phrases: [
        names.length > 0
          ? { key: 'home.say.unassigned', values: { count, names: namesOf(names, count, context) } }
          : { key: 'home.say.unassignedCount', values: { count } },
      ],
      link: can('users.manage')
        ? { to: one ? `/users/${firstId}` : '/users', label: one ? 'home.say.setBranch' : 'home.say.setBranches' }
        : undefined,
      tone: 'neutral',
    })
  }
  if (facts.transfersIn !== null) {
    lines.push({
      id: 'transfersIn',
      phrases: [{ key: 'home.say.transfersIncoming', values: { n: facts.transfersIn } }],
      link: can('stock.transfer')
        ? { to: '/stock/transfers?direction=in&status=sent', label: 'home.attention.transfers_incomingAction' }
        : undefined,
      tone: 'neutral',
    })
  }
  if (facts.lowStock !== null) {
    lines.push({
      id: 'lowStock',
      phrases: [{ key: 'home.say.lowStock', values: { n: facts.lowStock } }],
      link: can('products.view') ? { to: '/stock?status=low', label: 'home.attention.low_stockAction' } : undefined,
      tone: 'warning',
    })
  }
  if (facts.trialDays !== null) {
    lines.push({
      id: 'trial',
      phrases: [{ key: 'home.say.trial', values: { count: facts.trialDays } }],
      tone: 'warning',
    })
  }
  if (facts.usersNear) {
    lines.push({
      id: 'usersNear',
      phrases: [{ key: 'home.say.usersNear', values: facts.usersNear }],
      link: can('users.manage') ? { to: '/users', label: 'home.attention.limit_users_nearAction' } : undefined,
      tone: 'warning',
    })
  }
  if (facts.branchesFull) {
    lines.push({
      id: 'branchesFull',
      phrases: [{ key: 'home.say.branchesFull', values: facts.branchesFull }],
      link: can('branches.manage')
        ? { to: '/branches', label: 'home.attention.limit_branches_reachedAction' }
        : undefined,
      tone: 'warning',
    })
  }
  return lines
}

export const CLEAR_LINE: Line = { id: 'clear', phrases: [{ key: 'home.say.clear' }], tone: 'success' }

/** Who did an event, in words: "the platform" for the platform's own changes. */
export function actorName(event: DayEvent, { t }: Context): string | null {
  if (event.actor && event.actor.id === null && event.actor.name === 'platform') return t('home.say.platform')
  const name = whoOf(event)
  return name === null ? null : clean(name)
}

/** What happened today, from the trail; nothing at all without it. */
export function happenedLines(facts: Facts, context: Context): Line[] {
  const day = facts.day
  if (!day) return []
  if (day.count === 0) return [{ id: 'quiet', phrases: [{ key: 'home.say.quiet' }], tone: 'neutral' }]
  const { t } = context
  const lines: Line[] = []
  if (day.people.length > 0) {
    const names = namesOf(day.people, day.people.length, context, 3)
    lines.push({ id: 'people', phrases: [{ key: 'home.say.signedIn', values: { count: day.people.length, names } }] })
  }
  const latestAdmin = day.admin[0]
  if (latestAdmin) {
    lines.push({
      id: 'admin',
      phrases: [
        {
          key: 'home.say.admin',
          values: {
            count: day.admin.length,
            event: eventName(t, latestAdmin.event),
            time: time(latestAdmin.occurred_at, context),
          },
        },
      ],
    })
  }
  if (day.last) {
    const name = actorName(day.last, context)
    const today = cairoToday()
    lines.push({
      id: 'last',
      phrases: [
        {
          key: name ? 'home.say.last' : 'home.say.lastAnon',
          values: { event: eventName(t, day.last.event), time: time(day.last.occurred_at, context), name: name ?? '' },
        },
      ],
      link: context.can('audit.view')
        ? { to: `/audit?from=${today}&to=${today}`, label: 'home.say.readLog' }
        : undefined,
    })
  }
  return lines
}

/** Brief's lead: how much the day held since its first event. */
export function leadPhrases(facts: Facts, context: Context): Phrase[] {
  const day = facts.day
  if (!day) return []
  if (day.count === 0 || !day.firstAt) return [{ key: 'home.brief.lead', values: { count: 0 } }]
  const at = time(day.firstAt, context)
  const phrases: Phrase[] = [
    day.truncated
      ? { key: 'home.brief.leadMore', values: { count: day.count, time: at } }
      : { key: 'home.brief.lead', values: { count: day.count, time: at } },
  ]
  if (day.failed > 0) phrases.push({ key: 'home.brief.leadFailed', values: { count: day.failed } })
  else if (day.signIns * 2 > day.count) phrases.push({ key: 'home.brief.leadMostly' })
  return phrases
}

/** Brief's headline: the part of the day, calm or worth a look, and how many things wait. */
export function headlinePhrases(facts: Facts, needs: Line[], part: DayPart): Phrase[] {
  const mood = needs.some((line) => line.tone === 'warning') ? 'watch' : 'calm'
  return [
    { key: `home.brief.headline.${mood}.${part}`, values: { shop: clean(facts.shop) } },
    { key: 'home.brief.waiting', values: { count: needs.length } },
  ]
}

/** The Timeline's headline after the greeting: the day's count, what needs review, the trial. */
export function timelineClauses(facts: Facts): Phrase[] {
  const clauses: Phrase[] = []
  if (facts.day) {
    clauses.push({
      key: facts.day.truncated ? 'home.timeline.eventsMore' : 'home.timeline.events',
      values: { count: facts.day.count },
    })
  }
  if (facts.failed24h) clauses.push({ key: 'home.timeline.failed', values: { count: facts.failed24h } })
  if (facts.requests) clauses.push({ key: 'home.timeline.requests', values: { count: facts.requests.count } })
  if (facts.trialDays !== null) clauses.push({ key: 'home.timeline.trial', values: { count: facts.trialDays } })
  if (clauses.length === 0) clauses.push({ key: 'home.timeline.clear' })
  return clauses
}
