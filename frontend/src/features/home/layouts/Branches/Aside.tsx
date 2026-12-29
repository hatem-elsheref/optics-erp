import { ArrowLeftIcon, PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Avatar } from '@/components/layout/Avatar'
import { RelativeTime } from '@/components/RelativeTime'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import type { Dashboard } from '../../api'
import { MAX_SLOTS } from './slots'

/** Room left in the plan: a dashed storefront per branch it still allows, the first one with "add a branch". */
export function EmptySlots({ count, max, className }: { count: number; max: number; className?: string }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const shown = Math.min(count, MAX_SLOTS)
  if (shown === 0) return null
  return (
    <ul aria-label={t('home.branches.slots')} className={cn('grid gap-4', className)}>
      {Array.from({ length: shown }, (_, index) => {
        const rest = index === shown - 1 ? count - shown : 0
        return (
          <li
            key={index}
            data-testid="branch-slot"
            className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-[repeating-linear-gradient(-45deg,transparent_0_10px,color-mix(in_oklab,var(--color-muted)_40%,transparent)_10px_20px)] p-6 text-center"
          >
            <span
              aria-hidden
              className="grid size-10 place-items-center rounded-xl border border-dashed text-muted-foreground"
            >
              <PlusIcon className="size-5" />
            </span>
            <p className="text-sm font-bold text-muted-foreground">{t('home.branches.slot')}</p>
            {index === 0 && (
              <p className="text-xs text-muted-foreground">{t('home.branches.slotHint', { count: max })}</p>
            )}
            {rest > 0 && (
              <p className="text-xs text-muted-foreground">{t('home.branches.slotsMore', { count: rest })}</p>
            )}
            {index === 0 && can('branches.manage') && (
              <Link
                to="/branches"
                className="mt-1 inline-flex items-center gap-1 -mx-1 rounded px-1 text-sm font-bold text-primary outline-none transition-colors hover:bg-primary/10"
              >
                {t('home.branches.addBranch')}
                <ArrowLeftIcon aria-hidden className="size-3.5 ltr:rotate-180" />
              </Link>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Active staff with no branch, who cannot work until they get one. */
export function UnassignedStrip({ people }: { people: NonNullable<Dashboard['unassigned_users']> }) {
  const { t } = useTranslation()
  if (people.length === 0) return null
  return (
    <section aria-labelledby="branches-unassigned" className="rounded-2xl border bg-card px-5 py-4">
      <h2 id="branches-unassigned" className="pb-2 text-sm font-bold text-muted-foreground">
        {t('home.branches.unassigned')}
      </h2>
      <ul className="divide-y">
        {people.map((person) => (
          <li key={person.id} className="flex items-center gap-3 py-2.5">
            <Avatar name={person.name} tone="neutral" className="size-9" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-bold">
                <bdi>{person.name}</bdi>
              </span>
              <span className="text-xs text-muted-foreground">
                {person.created_at ? <RelativeTime at={person.created_at} /> : null} · {t('home.branches.noBranch')}
              </span>
            </span>
            <Button asChild variant="outline" size="sm">
              <Link to={`/users/${person.id}`} aria-label={t('home.branches.assignFor', { name: person.name })}>
                {t('home.branches.assign')}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
