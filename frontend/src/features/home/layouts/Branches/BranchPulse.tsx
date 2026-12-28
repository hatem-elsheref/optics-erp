import { ArrowLeftIcon, KeyRoundIcon, LogInIcon, ShieldAlertIcon } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { eventName } from '@/lib/audit'
import { useAuth } from '@/lib/session'
import { cairoClock } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { BranchToday, DayEvent } from '../../api'
import { actorName } from '../../shared/sentences'
import { useSayContext } from '../../shared/useSayContext'
import { HourBars } from './HourBars'

/** The branch's day by hour (with audit.view), its latest event, and what needs attention there. */
export function BranchPulse({ branch, events }: { branch: BranchToday; events: DayEvent[] | null }) {
  const { t, i18n } = useTranslation()
  const context = useSayContext()
  const total = branch.hours.reduce((sum, hour) => sum + hour.events, 0)
  const last = events?.find((event) => event.branch_id === branch.id)
  const who = last ? actorName(last, context) : null

  return (
    <div className="flex flex-col gap-5">
      {events !== null && (
        <section aria-label={t('home.branches.pulse')}>
          <div className="flex items-baseline justify-between pb-3">
            <h3 className="text-sm font-bold">{t('home.branches.pulse')}</h3>
            <span className="text-xs font-bold tabular-nums">{t('home.branches.events', { count: total })}</span>
          </div>
          {total === 0 ? (
            <p className="flex h-40 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
              {t('home.branches.pulseEmpty')}
            </p>
          ) : (
            <HourBars hours={branch.hours} />
          )}
          {last && (
            <p className="mt-8 flex items-center gap-2 text-xs text-muted-foreground">
              <LogInIcon aria-hidden className="size-3.5 text-primary" />
              <span className="flex-1 truncate">
                <Trans
                  t={t}
                  i18nKey="home.branches.last"
                  values={{ name: who ?? '—', event: eventName(t, last.event) }}
                  components={{ b: <b className="font-bold text-foreground" /> }}
                />
              </span>
              <time className="tabular-nums">{cairoClock(last.occurred_at, i18n.language)}</time>
            </p>
          )}
        </section>
      )}
      <BranchAttention branch={branch} />
    </div>
  )
}

function BranchAttention({ branch }: { branch: BranchToday }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const items = branch.attention.filter(
    (item) => item.code === 'failed_logins' || item.code === 'password_reset_requests',
  )
  if (items.length === 0) return null
  return (
    <section aria-label={t('home.branches.attention')}>
      <h3 className="pb-2 text-sm font-bold">{t('home.branches.attention')}</h3>
      <ul className="flex flex-col gap-2">
        {items.map((item) => {
          const failed = item.code === 'failed_logins'
          const Icon = failed ? ShieldAlertIcon : KeyRoundIcon
          const to = failed ? `/audit?event=auth.login_failed&branch_id=${branch.id}` : '/users?view=requests'
          const allowed = can(failed ? 'audit.view' : 'users.manage')
          const body = (
            <>
              <Icon aria-hidden className={cn('size-4 shrink-0', failed ? 'text-warning' : 'text-primary')} />
              <span className="flex-1">
                {t(`home.branches.att.${item.code as 'failed_logins'}`, { count: item.params.count ?? 0 })}
              </span>
              {allowed && <ArrowLeftIcon aria-hidden className="size-3.5 text-muted-foreground ltr:rotate-180" />}
            </>
          )
          const look = cn(
            'flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm',
            failed ? 'border-warning/35 bg-warning/10 text-warning' : 'text-foreground',
          )
          return (
            <li key={item.code}>
              {allowed ? (
                <Link to={to} className={cn(look, 'outline-none transition-colors hover:border-current')}>
                  {body}
                </Link>
              ) : (
                <span className={look}>{body}</span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
