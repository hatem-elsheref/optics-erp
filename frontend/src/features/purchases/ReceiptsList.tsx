import { FileTextIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListEmpty } from '@/components/data/ListEmpty'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { receiptPath, type ReceiptRow } from '@/lib/suppliers'
import { useListParams } from '@/lib/useListParams'

import { RECEIPT_FILTERS, RECEIPT_SORT } from './api'
import { useReceipts } from './hooks'
import { ReceiptsToolbar } from './ReceiptsToolbar'
import { useReceiptColumns } from './useReceiptColumns'

const rowId = (row: ReceiptRow) => row.id

/** The active branch's receipts (or every allowed branch's), newest receipt date first. */
export function ReceiptsList({ add }: { add: ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const params = useListParams(RECEIPT_FILTERS)
  const list = useReceipts(params.request)
  const rows = list.data?.data
  const allBranches = params.values.all_branches === '1'
  const columns = useColumns('receipts', useReceiptColumns(allBranches), rows ?? [], rowId)

  return (
    <>
      <ReceiptsToolbar params={params} columns={columns} />
      {rows && rows.length > 0 && (
        <DataTable
          columns={columns}
          label={t('purchases.tabs.receipts')}
          sort={params.values.sort}
          sortFallback={RECEIPT_SORT}
          onSort={(sort) => params.update({ sort: sort === RECEIPT_SORT ? '' : sort })}
          stale={list.isPlaceholderData}
          onRowEnter={(row) => void navigate(receiptPath(row))}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {rows?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={params.isFiltered()}
          onClear={() => params.clear(['sort'])}
          icon={FileTextIcon}
          title={t('purchases.empty')}
          description={t('purchases.emptyHint')}
          action={add}
        />
      )}
      <ListStatus list={list} paging={params} columns={6} pager={false} />
    </>
  )
}
