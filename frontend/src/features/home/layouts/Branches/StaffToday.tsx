import { useTranslation } from 'react-i18next'

import { Avatar } from '@/components/layout/Avatar'
import { useAuth } from '@/lib/session'
import { cairoClock } from '@/lib/time'
import { roleLabel } from '@/lib/roles'

import type { StaffToday as Person } from '../../api'
import { sortStaff } from './branchData'

/** Rows shown before "and n more". */
const SHOWN = 6

function Status({ person }: { person: Person }) {
  const { t, i18n } = useTranslation()
  if (person.first_login_at)
    return (
      <time dateTime={person.first_login_at} className="text-xs text-muted-foreground tabular-nums">
        {cairoClock(person.first_login_at, i18n.language)}
      </time>
    )
  if (person.failed_logins_today > 0)
    return (
      <span className="text-xs font-medium text-warning">
        {t('home.branches.failed', { count: person.failed_logins_today })}
      </span>
    )
  return <span className="text-xs text-muted-foreground/80">{t('home.branches.notYet')}</span>
}

/** The branch's staff today: present (with their first sign-in), failed attempts, not signed in. */
export function StaffToday({ staff }: { staff: Person[] }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const present = staff.filter((person) => person.first_login_at).length
  const sorted = sortStaff(staff)
  return (
    <section aria-label={t('home.branches.present')}>
      <div className="flex items-baseline justify-between pb-2">
        <h3 className="text-sm font-bold">{t('home.branches.present')}</h3>
        <span className="text-xs font-bold tabular-nums">
          {t('home.branches.presentOf', { present, total: staff.length })}
        </span>
      </div>
      {staff.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">{t('home.branches.noStaff')}</p>
      ) : (
        <ul className="divide-y">
          {sorted.slice(0, SHOWN).map((person) => (
            <li key={person.id} className="flex items-center gap-3 py-2.5">
              <span className="relative">
                <Avatar name={person.name} tone={person.id === me.id ? 'primary' : 'neutral'} className="size-9" />
                {person.first_login_at && (
                  <span
                    aria-hidden
                    className="absolute -bottom-0.5 -start-0.5 size-3 rounded-full border-2 border-card bg-success"
                  />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">
                  <bdi>{person.name}</bdi>
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  <bdi>{roleLabel(person.role, t)}</bdi>
                </span>
              </span>
              <Status person={person} />
            </li>
          ))}
          {sorted.length > SHOWN && (
            <li className="py-2.5 text-xs text-muted-foreground">
              {t('home.branches.more', { count: sorted.length - SHOWN })}
            </li>
          )}
        </ul>
      )}
    </section>
  )
}
