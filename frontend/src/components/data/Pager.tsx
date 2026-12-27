import { motion } from 'motion/react'
import { Trans, useTranslation } from 'react-i18next'

import { quick } from '@/lib/motion'
import type { PageMeta } from '@/lib/paging'
import { cn } from '@/lib/utils'

import { PageLinks } from './PageLinks'
import { PageSizeMenu } from './PageSizeMenu'

type Props = {
  meta: PageMeta
  onPage: (page: number) => void
  perPage: number
  onPerPage: (size: number) => void
  /** A page is being read: the links wait. */
  busy?: boolean
  /** Leave out the rows-per-page choice (a short feed). */
  fixedSize?: boolean
  className?: string
}

const number = new Intl.NumberFormat('en')

/**
 * The footer bar of a paged list (inside the table card, under a hairline): where you are ("Showing 1–15 of 240",
 * the total stressed) with the rows-per-page menu on one side, the page controls on the other. With one page only
 * the words and the rows menu are left.
 */
export function Pager({ meta, onPage, perPage, onPerPage, busy, fixedSize, className }: Props) {
  const { t } = useTranslation()
  const { current_page: current, last_page: last, total } = meta
  const go = (page: number) => {
    if (!busy && page !== current && page >= 1 && page <= last) onPage(page)
  }
  const range = `${meta.from ?? 0}-${meta.to ?? 0}-${total}`

  return (
    <nav
      aria-label={t('list.pagination')}
      className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm', className)}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <motion.p
          key={range}
          data-slot="range"
          aria-live="polite"
          initial={{ opacity: 0.35 }}
          animate={{ opacity: 1 }}
          transition={quick}
          className="px-1 whitespace-nowrap text-muted-foreground tabular-nums"
        >
          {total === 0 ? (
            t('list.rangeEmpty')
          ) : (
            <Trans
              i18nKey="list.range"
              values={{
                from: number.format(meta.from ?? 0),
                to: number.format(meta.to ?? 0),
                total: number.format(total),
              }}
              components={{
                lead: <span className="max-sm:hidden" />,
                num: <span dir="ltr" className="text-foreground/85" />,
                total: <strong className="font-bold text-foreground" />,
              }}
            />
          )}
        </motion.p>
        {!fixedSize && (
          <>
            <span aria-hidden className="h-4 w-px bg-border" />
            <PageSizeMenu value={perPage} onChange={onPerPage} />
          </>
        )}
      </div>
      {last > 1 && <PageLinks current={current} last={last} go={go} />}
    </nav>
  )
}
