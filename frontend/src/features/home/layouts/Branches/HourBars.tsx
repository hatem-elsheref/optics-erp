import { useTranslation } from 'react-i18next'

import { hourLabel } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { BranchToday } from '../../api'
import { barsOf } from './branchData'

/** The branch's day by hour: the current hour lit, failed sign-ins in warning on top of their hour. */
export function HourBars({ hours }: { hours: BranchToday['hours'] }) {
  const { t, i18n } = useTranslation()
  const bars = barsOf(hours)
  const top = Math.max(1, ...bars.map((bar) => bar.events))
  const every = bars.length > 8 ? 3 : 1
  return (
    <div className="mb-6 flex h-40 items-end gap-1.5 border-b pb-px">
      {bars.map((bar, index) => {
        const current = index === bars.length - 1
        const label = t('home.branches.hour', { hour: hourLabel(bar.hour, i18n.language), count: bar.events })
        return (
          <div key={bar.hour} className="relative flex h-full flex-1 flex-col justify-end" title={label}>
            <span className="sr-only">{label}</span>
            <span
              aria-hidden
              className="mx-auto flex w-full max-w-10 flex-col justify-end overflow-hidden rounded-t-md"
              style={{ height: `${(bar.events / top) * 100}%` }}
            >
              {bar.failed > 0 && <span className="bg-warning" style={{ flexGrow: bar.failed }} />}
              <span
                className={cn(current ? 'bg-primary' : 'bg-primary/40')}
                style={{ flexGrow: bar.events - bar.failed }}
              />
            </span>
            {index % every === 0 && (
              <span
                aria-hidden
                className="absolute -bottom-5 start-1/2 text-[0.6875rem] whitespace-nowrap text-muted-foreground ltr:-translate-x-1/2 rtl:translate-x-1/2"
              >
                {hourLabel(bar.hour, i18n.language)}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
