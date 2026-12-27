import {
  ArrowLeftIcon,
  BuildingIcon,
  CircleCheckIcon,
  HourglassIcon,
  KeyRoundIcon,
  ShieldAlertIcon,
  UsersIcon,
  UserXIcon,
  type LucideIcon,
} from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import type { Attention, AttentionCode } from './api'

type Kind = {
  icon: LucideIcon
  warning: boolean
  /** Where the fix is, and what opening it needs. None for the trial: only the platform can extend it. */
  fix?: { to: string; permission: string }
}

const KINDS: Record<AttentionCode, Kind> = {
  trial_ending: { icon: HourglassIcon, warning: true },
  failed_logins: {
    icon: ShieldAlertIcon,
    warning: true,
    fix: { to: '/audit?event=auth.login_failed', permission: 'audit.view' },
  },
  users_without_branch: { icon: UserXIcon, warning: false, fix: { to: '/users', permission: 'users.manage' } },
  limit_users_near: { icon: UsersIcon, warning: true, fix: { to: '/users', permission: 'users.manage' } },
  password_reset_requests: {
    icon: KeyRoundIcon,
    warning: true,
    fix: { to: '/users?view=requests', permission: 'users.manage' },
  },
  limit_branches_reached: {
    icon: BuildingIcon,
    warning: true,
    fix: { to: '/branches', permission: 'branches.manage' },
  },
}

const known = (item: Attention): item is Attention & { code: AttentionCode } => item.code in KINDS

function Item({ item }: { item: Attention & { code: AttentionCode } }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const kind = KINDS[item.code]
  const { days = 0, count = 0, active = 0, max = 0 } = item.params
  const Icon = kind.icon
  return (
    <li className="flex gap-3 px-5 py-4">
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-xl',
          kind.warning ? 'bg-warning/12 text-warning' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon aria-hidden className="size-4" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium tabular-nums">
          {t(`home.attention.${item.code}`, { days, n: count, active, max })}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t(`home.attention.${item.code}Hint`)}</p>
        {kind.fix && can(kind.fix.permission) && (
          <Link
            to={kind.fix.to}
            className="mt-2 inline-flex items-center gap-1 rounded text-xs font-medium text-primary underline-offset-4 outline-none hover:underline"
          >
            {t(`home.attention.${item.code as Exclude<AttentionCode, 'trial_ending'>}Action`)}
            <ArrowLeftIcon aria-hidden className="size-3.5 ltr:rotate-180" />
          </Link>
        )}
      </div>
    </li>
  )
}

/** What the shop should look at, each with the way to fix it; a calm line when there is nothing. */
export function NeedsAttention({ items, className }: { items: Attention[]; className?: string }) {
  const { t } = useTranslation()
  const titleId = useId()
  const shown = items.filter(known)

  return (
    <section aria-labelledby={titleId} className={cn('flex flex-col rounded-2xl border bg-card', className)}>
      <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-4">
        <h2 id={titleId} className="text-lg font-bold">
          {t('home.attention.title')}
        </h2>
        {shown.length > 0 && (
          <Badge tone="warning" className="tabular-nums">
            {shown.length}
          </Badge>
        )}
      </header>
      {shown.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 border-t px-6 py-10 text-center">
          <span className="mb-3 grid size-11 place-items-center rounded-xl bg-success/12 text-success">
            <CircleCheckIcon aria-hidden className="size-5" strokeWidth={1.9} />
          </span>
          <p className="text-base font-bold">{t('home.attention.clearTitle')}</p>
          <p className="text-sm text-muted-foreground">{t('home.attention.clearHint')}</p>
        </div>
      ) : (
        <ul aria-label={t('home.attention.title')} className="divide-y border-t">
          {shown.map((item) => (
            <Item key={item.code} item={item} />
          ))}
        </ul>
      )}
    </section>
  )
}
