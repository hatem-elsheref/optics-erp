import { ArrowLeftRightIcon, ArrowRightIcon, SendIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import { DataTable } from '@/components/data/DataTable'
import { DataToolbar } from '@/components/data/DataToolbar'
import { FilterSelect } from '@/components/data/FilterSelect'
import { ListEmpty } from '@/components/data/ListEmpty'
import { screens } from '@/components/layout/screens'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { Segmented } from '@/components/ui/segmented'
import { transferPath } from '@/lib/documentPaths'
import { useAuth } from '@/lib/session'
import { useListParams } from '@/lib/useListParams'

import { TRANSFER_FILTERS, TRANSFER_STATUSES, type TransferRow } from './transferApi'
import { useTransfers } from './transferHooks'
import { useTransferColumns } from './useTransferColumns'

const rowId = (row: TransferRow) => row.id
type Way = 'all' | 'in' | 'out'

/** `/stock/transfers`: what the active branch sent and what was sent to it, newest first. */
export function TransfersPage() {
  const { t } = useTranslation()
  const { can, activeBranch } = useAuth()
  const navigate = useNavigate()
  const params = useListParams(TRANSFER_FILTERS)
  const list = useTransfers(params.request)
  const rows = list.data?.data
  const columns = useColumns('transfers', useTransferColumns(), rows ?? [], rowId)
  const way: Way =
    params.values.direction === 'in' || params.values.direction === 'out' ? params.values.direction : 'all'

  const send = can('stock.transfer') && (
    <Button asChild>
      <Link to={`${screens.transfers.path}/new`} data-new-item aria-keyshortcuts="n">
        <SendIcon aria-hidden />
        {t('transfers.add')}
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
        title={t('nav.transfers')}
        description={t('transfers.description', { branch: activeBranch?.name ?? '' })}
        actions={send}
      />
      <Segmented<Way>
        label={t('transfers.direction')}
        value={way}
        onChange={(next) => params.update({ direction: next === 'all' ? '' : next })}
        options={[
          { value: 'all', label: t('transfers.ways.all') },
          { value: 'in', label: t('transfers.ways.in') },
          { value: 'out', label: t('transfers.ways.out') },
        ]}
        className="self-start"
      />
      <DataToolbar
        label={t('list.filters')}
        filtered={params.values.status !== ''}
        activeFilters={params.values.status !== '' ? 1 : 0}
        onClear={() => params.update({ status: '' })}
        filters={
          <FilterSelect
            label={t('transfers.columns.status')}
            value={params.values.status}
            options={TRANSFER_STATUSES.map((value) => ({ value, label: t(`transfers.statuses.${value}`) }))}
            onChange={(status) => params.update({ status })}
          />
        }
        end={<ColumnsMenu columns={columns} />}
      />
      {rows && rows.length > 0 && (
        <DataTable
          columns={columns}
          label={t('nav.transfers')}
          stale={list.isPlaceholderData}
          onRowEnter={(row) => void navigate(transferPath(row.id))}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {rows?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          // The way (in/out) is a view, not a filter (this list has no sort): an empty "incoming" is "nothing yet", and Clear keeps the view.
          filtered={params.isFiltered(['direction'])}
          onClear={() => params.update({ status: '' })}
          icon={ArrowLeftRightIcon}
          title={t('transfers.empty')}
          description={t('transfers.emptyHint')}
          action={send}
        />
      )}
      <ListStatus list={list} paging={params} columns={6} pager={false} />
    </div>
  )
}
