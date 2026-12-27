import { ChevronFirstIcon, ChevronLastIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Select } from '@/components/ui/select'
import { PAGE_SIZES, pageSlots, type PageMeta } from '@/lib/paging'
import { cn } from '@/lib/utils'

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
 * Under every paged list: where you are ("1–15 of 240"), rows per page, and numbered pages with first, previous,
 * next and last (`1 … 4 5 6 … 16`). A phone shows previous, "page 4 of 16" and next.
 */
export function Pager({ meta, onPage, perPage, onPerPage, busy, fixedSize, className }: Props) {
  const { t } = useTranslation()
  const { current_page: current, last_page: last, total } = meta
  const go = (page: number) => () => {
    if (!busy && page !== current && page >= 1 && page <= last) onPage(page)
  }

  return (
    <nav
      aria-label={t('list.pagination')}
      className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground', className)}
    >
      <p aria-live="polite" className="tabular-nums">
        {total === 0
          ? t('list.rangeEmpty')
          : t('list.range', {
              from: number.format(meta.from ?? 0),
              to: number.format(meta.to ?? 0),
              total: number.format(total),
            })}
      </p>
      {!fixedSize && (
        <div className="flex items-center gap-2 max-sm:hidden">
          <span aria-hidden>{t('list.perPage')}</span>
          <Select
            aria-label={t('list.perPage')}
            value={String(perPage)}
            onChange={(size) => onPerPage(Number(size))}
            options={PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))}
            className="h-8 w-20 min-w-0"
          />
        </div>
      )}
      {last > 1 && (
        <ul className="ms-auto flex items-center gap-1">
          <Step label={t('list.firstPage')} disabled={current === 1} onClick={go(1)} className="max-sm:hidden">
            <ChevronFirstIcon aria-hidden className="rtl:rotate-180" />
          </Step>
          <Step label={t('list.previousPage')} disabled={current === 1} onClick={go(current - 1)}>
            <ChevronLeftIcon aria-hidden className="rtl:rotate-180" />
          </Step>
          <li className="px-2 tabular-nums sm:hidden">{t('list.pageOf', { page: current, last })}</li>
          {pageSlots(current, last).map((slot, index) =>
            slot === 'gap' ? (
              <li key={`gap-${index}`} aria-hidden className="w-6 text-center max-sm:hidden">
                …
              </li>
            ) : (
              <li key={slot} className="max-sm:hidden">
                <button
                  type="button"
                  onClick={go(slot)}
                  aria-current={slot === current ? 'page' : undefined}
                  aria-label={t('list.page', { page: slot })}
                  className={cn(
                    'grid h-8 min-w-8 place-items-center rounded-lg px-2 font-medium tabular-nums transition-colors',
                    slot === current
                      ? 'bg-primary/12 text-primary'
                      : 'text-foreground/80 hover:bg-muted hover:text-foreground',
                  )}
                >
                  {slot}
                </button>
              </li>
            ),
          )}
          <Step label={t('list.nextPage')} disabled={current === last} onClick={go(current + 1)}>
            <ChevronRightIcon aria-hidden className="rtl:rotate-180" />
          </Step>
          <Step label={t('list.lastPage')} disabled={current === last} onClick={go(last)} className="max-sm:hidden">
            <ChevronLastIcon aria-hidden className="rtl:rotate-180" />
          </Step>
        </ul>
      )}
    </nav>
  )
}

function Step(props: {
  label: string
  disabled: boolean
  onClick: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <li className={props.className}>
      <button
        type="button"
        aria-label={props.label}
        disabled={props.disabled}
        onClick={props.onClick}
        className="grid size-8 place-items-center rounded-lg border bg-card text-foreground/80 transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4"
      >
        {props.children}
      </button>
    </li>
  )
}
