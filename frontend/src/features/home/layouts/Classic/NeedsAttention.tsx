import { ArrowLeftIcon, CircleCheckIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import type { Attention, AttentionCode } from '../../api'
import { ATTENTION_KINDS, knownAttention, type KnownAttention } from '../../shared/attention'

function Item({ item }: { item: KnownAttention }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const kind = ATTENTION_KINDS[item.code]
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
            className="mt-2 inline-flex items-center gap-1 -mx-1 rounded px-1 text-xs font-medium text-primary outline-none transition-colors hover:bg-primary/10"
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
  const shown = knownAttention(items)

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
