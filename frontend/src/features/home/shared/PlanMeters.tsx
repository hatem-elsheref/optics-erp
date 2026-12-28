import { useTranslation } from 'react-i18next'

import { cairoDay, msUntil } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { Dashboard, Usage } from '../api'

/** Used share at or above which a meter turns to warning (as the classic tiles do). */
const NEAR = 0.9
const DAY = 86_400_000

const warn = (usage: Usage) => usage.max > 0 && usage.active / usage.max >= NEAR

function Meter({ usage, className }: { usage: Usage; className?: string }) {
  const share = usage.max > 0 ? Math.min(1, usage.active / usage.max) : 1
  return (
    <span aria-hidden className={cn('block h-1 overflow-hidden rounded-full bg-muted', className)}>
      <span
        className={cn('block h-full rounded-full', warn(usage) ? 'bg-warning' : 'bg-primary')}
        style={{ width: `${share * 100}%` }}
      />
    </span>
  )
}

/** A meter cut in one segment per allowed seat, for small limits (branches): you can count them. */
function Segments({ usage }: { usage: Usage }) {
  if (usage.max > 12) return <Meter usage={usage} className="mt-2 w-24" />
  return (
    <span aria-hidden className="mt-2 flex w-24 gap-0.5">
      {Array.from({ length: usage.max }, (_, index) => (
        <span
          key={index}
          className={cn(
            'h-1 flex-1 rounded-full',
            index < usage.active ? (warn(usage) ? 'bg-warning' : 'bg-primary') : 'bg-muted',
          )}
        />
      ))}
    </span>
  )
}

type Row = { id: 'trial' | 'staff' | 'branches'; label: string; usage?: Usage; days?: number; until?: string }

/** The plan as the server sent it: the trial while it runs, staff and branches when the viewer may see them. */
function usePlanRows(data: Dashboard): Row[] {
  const { t, i18n } = useTranslation()
  const rows: Row[] = []
  const ends = data.tenant.status === 'trial' ? data.tenant.trial_ends_at : null
  if (ends && msUntil(ends) > 0) {
    rows.push({
      id: 'trial',
      label: t('home.plan.trial'),
      days: Math.ceil(msUntil(ends) / DAY),
      until: cairoDay(i18n.language, ends),
    })
  }
  if (data.staff) rows.push({ id: 'staff', label: t('home.plan.staff'), usage: data.staff })
  if (data.branches) rows.push({ id: 'branches', label: t('home.plan.branches'), usage: data.branches })
  return rows
}

function Figure({ row }: { row: Row }) {
  const { t } = useTranslation()
  if (row.usage)
    return (
      <span className="tabular-nums">
        <b className="text-lg font-extrabold">{row.usage.active}</b>
        <span className="text-sm text-muted-foreground"> / {row.usage.max}</span>
      </span>
    )
  return (
    <span className="text-sm text-muted-foreground tabular-nums">
      <b className="text-lg font-extrabold text-warning">{row.days}</b> {t('home.plan.days', { count: row.days ?? 0 })}
    </span>
  )
}

/** Stacked rows (Brief's rail, Timeline's footer): label and figure, a meter under each limit. */
export function PlanRows({ data, className }: { data: Dashboard; className?: string }) {
  const { t } = useTranslation()
  const rows = usePlanRows(data)
  if (rows.length === 0) return null
  return (
    <dl className={cn('flex flex-col', className)}>
      {rows.map((row) => (
        <div key={row.id} className="flex flex-col gap-2 border-b py-3 last:border-0">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-sm text-muted-foreground">{row.label}</dt>
            <dd aria-label={row.usage ? t('home.plan.of', row.usage) : undefined}>
              <Figure row={row} />
            </dd>
          </div>
          {row.usage && <Meter usage={row.usage} />}
          {row.until && (
            <span className="text-xs text-muted-foreground">{t('home.plan.until', { date: row.until })}</span>
          )}
        </div>
      ))}
    </dl>
  )
}

/** In a header (Branches): the figures side by side, branches as countable segments. */
export function PlanInline({ data, className }: { data: Dashboard; className?: string }) {
  const { t } = useTranslation()
  const rows = usePlanRows(data)
  if (rows.length === 0) return null
  return (
    <dl aria-label={t('home.plan.title')} className={cn('flex flex-wrap items-start gap-x-8 gap-y-3', className)}>
      {rows.map((row) => (
        <div key={row.id} className="flex flex-col">
          <dt className="text-xs text-muted-foreground">{row.label}</dt>
          <dd aria-label={row.usage ? t('home.plan.of', row.usage) : undefined}>
            <Figure row={row} />
            {row.usage &&
              (row.id === 'branches' ? (
                <Segments usage={row.usage} />
              ) : (
                <Meter usage={row.usage} className="mt-2 w-24" />
              ))}
            {row.until && (
              <span className="mt-1 block text-xs text-muted-foreground">
                {t('home.plan.until', { date: row.until })}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
