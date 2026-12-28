import { HistoryIcon, SettingsIcon, StoreIcon, UsersIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { rowEnter } from '@/lib/motion'
import { useAuth } from '@/lib/session'
import { cairoClock, cairoToday } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { BranchToday, DayEvent } from '../../api'
import { BranchPulse } from './BranchPulse'
import { StaffToday } from './StaffToday'

function Opened({ branch }: { branch: BranchToday }) {
  const { t, i18n } = useTranslation()
  const first = branch.staff
    .map((person) => person.first_login_at)
    .filter((at): at is string => at !== null)
    .sort()[0]
  return (
    <p className="flex items-center gap-2 text-xs text-muted-foreground">
      <span aria-hidden className={cn('size-2 rounded-full', first ? 'bg-success' : 'bg-muted-foreground/50')} />
      {first ? t('home.branches.firstIn', { time: cairoClock(first, i18n.language) }) : t('home.branches.noSignIn')}
    </p>
  )
}

/** A branch as a storefront: awning, name, who is in today and how the day goes there. */
export function BranchPanel({
  branch,
  events,
  index,
}: {
  branch: BranchToday
  events: DayEvent[] | null
  index: number
}) {
  const { t } = useTranslation()
  const { activeBranch, can } = useAuth()
  const today = cairoToday()
  const titleId = `branch-${branch.id}`

  return (
    <motion.section
      {...rowEnter(index)}
      aria-labelledby={titleId}
      className={cn(
        '@container flex flex-col overflow-hidden rounded-2xl border bg-card',
        !branch.is_active && 'opacity-75',
      )}
    >
      <span aria-hidden className="awning block h-3.5" data-muted={branch.is_active ? undefined : ''} />
      <header className="flex items-center gap-3 border-b px-5 py-4">
        <span
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-xl',
            branch.is_active ? 'bg-primary/12 text-primary' : 'bg-muted text-muted-foreground',
          )}
        >
          <StoreIcon aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="flex items-center gap-2 text-lg font-extrabold">
            <bdi className="truncate">{branch.name}</bdi>
            <span dir="ltr" className="font-mono text-xs font-normal text-muted-foreground">
              {branch.code}
            </span>
          </h2>
          <Opened branch={branch} />
        </div>
        {!branch.is_active && <Badge dot>{t('home.branches.inactive')}</Badge>}
        {branch.is_active && activeBranch?.id === branch.id && <Badge tone="primary">{t('home.branches.yours')}</Badge>}
      </header>
      <div className="grid flex-1 @2xl:grid-cols-2">
        <div className="px-5 py-4 @2xl:border-e">
          <StaffToday staff={branch.staff} />
        </div>
        <div className="border-t px-5 py-4 @2xl:border-t-0">
          <BranchPulse branch={branch} events={events} />
        </div>
      </div>
      <footer className="flex flex-wrap items-center gap-2 border-t px-5 py-3">
        <Button asChild variant="outline" size="sm">
          <Link to={`/users?branch_id=${branch.id}`}>
            <UsersIcon aria-hidden />
            {t('home.branches.staffLink')}
          </Link>
        </Button>
        {can('audit.view') && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/audit?branch_id=${branch.id}&from=${today}&to=${today}`}>
              <HistoryIcon aria-hidden />
              {t('home.branches.activityLink')}
            </Link>
          </Button>
        )}
        {can('branches.manage') && (
          <Button asChild variant="ghost" size="sm" className="ms-auto">
            <Link to="/branches">
              <SettingsIcon aria-hidden />
              {t('home.branches.settingsLink')}
            </Link>
          </Button>
        )}
      </footer>
    </motion.section>
  )
}
