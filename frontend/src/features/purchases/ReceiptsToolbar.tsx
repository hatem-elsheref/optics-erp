import { useTranslation } from 'react-i18next'

import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import type { ColumnsState } from '@/components/data/columns'
import { DataToolbar } from '@/components/data/DataToolbar'
import { FilterSelect } from '@/components/data/FilterSelect'
import { SearchInput } from '@/components/data/SearchInput'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { useAuth } from '@/lib/session'
import { useAllSuppliers, type ReceiptRow } from '@/lib/suppliers'
import type { useListParams } from '@/lib/useListParams'

import type { ReceiptFilter } from './api'

type Props = { params: ReturnType<typeof useListParams<ReceiptFilter>>; columns: ColumnsState<ReceiptRow> }

const STATUSES = ['draft', 'posted', 'void'] as const
const PAYMENTS = ['unpaid', 'partial', 'paid'] as const

/** Search (number or supplier's invoice no), status and supplier in view; payment, dates, branches behind Filters. */
export function ReceiptsToolbar({ params, columns }: Props) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const { values, update } = params
  const suppliers = useAllSuppliers()
  const set = (['status', 'payment_status', 'supplier_id', 'from', 'all_branches'] as const).filter(
    (name) => values[name] !== '',
  )

  const more = set.filter((name) => name !== 'status' && name !== 'supplier_id').length

  return (
    <DataToolbar
      label={t('list.filters')}
      filtered={params.isFiltered()}
      activeFilters={set.length}
      onClear={() => params.clear(['sort'])}
      search={
        <SearchInput
          label={t('purchases.search')}
          placeholder={t('placeholders.receiptSearch')}
          value={values.q}
          onChange={(q) => update({ q })}
        />
      }
      filters={
        <>
          <FilterSelect
            label={t('purchases.columns.state')}
            value={values.status}
            options={STATUSES.map((value) => ({ value, label: t(`purchases.statuses.${value}`) }))}
            onChange={(status) => update({ status })}
          />
          <FilterSelect
            label={t('purchases.columns.supplier')}
            value={values.supplier_id}
            searchable
            options={(suppliers.data ?? []).map((supplier) => ({ value: supplier.id, label: supplier.name }))}
            onChange={(supplier_id) => update({ supplier_id })}
          />
        </>
      }
      moreActive={more}
      more={
        <>
          <FilterSelect
            label={t('purchases.payment')}
            value={values.payment_status}
            options={PAYMENTS.map((value) => ({ value, label: t(`receiptStates.${value}`) }))}
            onChange={(payment_status) => update({ payment_status })}
          />
          <DateRangePicker
            value={{ from: values.from, to: values.to }}
            onChange={(range) => update({ from: range.from ?? '', to: range.to ?? '' })}
          />
          {me.branches.length > 1 && (
            <FilterSelect
              label={t('purchases.reach')}
              value={values.all_branches}
              allLabel={t('purchases.thisBranch')}
              options={[{ value: '1', label: t('purchases.allBranches') }]}
              onChange={(all_branches) => update({ all_branches })}
            />
          )}
        </>
      }
      end={<ColumnsMenu columns={columns} />}
    />
  )
}
