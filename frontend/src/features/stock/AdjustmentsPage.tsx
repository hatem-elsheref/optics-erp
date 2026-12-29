import { ArrowRightIcon, HistoryIcon, PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { screens } from '@/components/layout/screens'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { adjustmentPath } from '@/lib/documentPaths'
import { useAuth } from '@/lib/session'
import { useListParams } from '@/lib/useListParams'

import { useAdjustmentColumns } from './AdjustmentsTable'
import type { AdjustmentRow } from './api'
import { useAdjustments } from './hooks'

const rowId = (row: AdjustmentRow) => row.id

/** The active branch's adjustments, newest first. The route asks for `products.view`. */
export function AdjustmentsPage() {
  const { t } = useTranslation()
  const { can, activeBranch } = useAuth()
  const navigate = useNavigate()
  const params = useListParams<never>([])
  const list = useAdjustments(params.request)
  const rows = list.data?.data
  const columns = useColumns('adjustments', useAdjustmentColumns(), rows ?? [], rowId)

  const adjust = can('stock.adjust') && (
    <Button asChild>
      <Link to={`${screens.stock.path}/adjustments/new`} data-new-item aria-keyshortcuts="n">
        <PlusIcon aria-hidden />
        {t('stock.adjust')}
      </Link>
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <Button asChild variant="ghost" size="sm" className="self-start ps-2">
        <Link to={screens.stock.path}>
          <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
          {t('nav.stock')}
        </Link>
      </Button>
      <PageHeader
        title={t('adjustment.list')}
        description={t('adjustment.listDescription', { branch: activeBranch?.name ?? '' })}
        actions={adjust}
      />
      {rows && rows.length > 0 && (
        <DataTable
          columns={columns}
          label={t('adjustment.list')}
          stale={list.isPlaceholderData}
          onRowEnter={(row) => void navigate(adjustmentPath(row.id))}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {rows?.length === 0 && !list.isPlaceholderData && (
        <EmptyState
          icon={HistoryIcon}
          title={t('adjustment.listEmpty')}
          description={t('adjustment.listEmptyHint')}
          action={adjust}
        />
      )}
      <ListStatus list={list} paging={params} columns={5} pager={false} />
    </div>
  )
}
