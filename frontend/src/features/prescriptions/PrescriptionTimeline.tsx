import { GitCompareArrowsIcon, GlassesIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { TableFooter } from '@/components/data/TableChrome'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useAuth } from '@/lib/session'
import { useActiveBranchKind } from '@/lib/useActiveBranchKind'

import type { PrescriptionItem } from './api'
import { CompareView } from './CompareView'
import { usePrescriptionHistory } from './hooks'
import { PrescriptionCard } from './PrescriptionCard'

/** Older first, so compare reads "from → to": by exam date, then by when it was recorded. */
const byAge = (a: PrescriptionItem, b: PrescriptionItem) =>
  a.examined_on.localeCompare(b.examined_on) || (a.created_at ?? '').localeCompare(b.created_at ?? '')

/** The customer page's Prescriptions tab: the history as cards, newest exam first; pick two to compare them. */
export function PrescriptionTimeline({ customer }: { customer: { id: string } }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  // A warehouse records none (`branch_not_shop`); its history is still read.
  const canWrite = useActiveBranchKind() === 'shop' && can('prescriptions.create')
  const [page, setPage] = useState(1)
  const [chosen, setChosen] = useState<PrescriptionItem[]>([])
  const [comparing, setComparing] = useState<{ pair: [string, string]; opener: HTMLElement } | null>(null)
  const list = usePrescriptionHistory(customer.id, page)
  const items = list.data?.data
  const paging = { perPage: 10, setPage, setPerPage: () => {} }
  const pair = chosen.length === 2 ? ([...chosen].sort(byAge).map((item) => item.id) as [string, string]) : null

  const select = (item: PrescriptionItem, on: boolean) =>
    setChosen((now) => (on ? [...now, item].slice(-2) : now.filter((other) => other.id !== item.id)))

  return (
    <div className="flex flex-col gap-4">
      {chosen.length > 0 && (
        <div className="sticky top-16 z-10 flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-4 py-2.5 shadow-[var(--shadow-pop)]">
          <span className="text-sm" aria-live="polite">
            {t('prescriptions.timeline.selected', { count: chosen.length })}
          </span>
          <Button variant="ghost" size="sm" className="ms-auto" onClick={() => setChosen([])}>
            {t('prescriptions.timeline.clear')}
          </Button>
          <Button
            size="sm"
            aria-disabled={pair === null || undefined}
            onClick={(event) => pair && setComparing({ pair, opener: event.currentTarget })}
          >
            <GitCompareArrowsIcon aria-hidden />
            {t('prescriptions.timeline.compare')}
          </Button>
        </div>
      )}
      {items && items.length > 0 && (
        <section className="flex flex-col gap-3" aria-label={t('prescriptions.timeline.title')}>
          {items.map((item) => {
            const selected = chosen.some((other) => other.id === item.id)
            return (
              <PrescriptionCard
                key={item.id}
                item={item}
                selected={selected}
                full={!selected && chosen.length === 2}
                onSelect={(on) => select(item, on)}
                canCorrect={canWrite}
                onCompare={(pair, opener) => setComparing({ pair, opener })}
              />
            )
          })}
          {(list.data?.meta.last_page ?? 1) > 1 && (
            <TableFooter>
              <ListPager list={list} paging={paging} fixedSize />
            </TableFooter>
          )}
        </section>
      )}
      {items?.length === 0 && (
        <EmptyState
          icon={GlassesIcon}
          title={t('prescriptions.timeline.empty')}
          description={t('prescriptions.timeline.emptyHint')}
          action={
            canWrite && (
              <Button asChild>
                <Link to={`/customers/${customer.id}/prescriptions/new`}>
                  <PlusIcon aria-hidden />
                  {t('prescriptions.timeline.new')}
                </Link>
              </Button>
            )
          }
        />
      )}
      <ListStatus list={list} paging={paging} columns={3} fixedSize pager={false} />
      {comparing && (
        <CompareView pair={comparing.pair} returnFocus={comparing.opener} onClose={() => setComparing(null)} />
      )}
    </div>
  )
}
