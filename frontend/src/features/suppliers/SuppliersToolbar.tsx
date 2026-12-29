import { useTranslation } from 'react-i18next'

import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import type { ColumnsState } from '@/components/data/columns'
import { DataToolbar } from '@/components/data/DataToolbar'
import { FilterSelect } from '@/components/data/FilterSelect'
import { SearchInput } from '@/components/data/SearchInput'
import { Select } from '@/components/ui/select'
import type { useListParams } from '@/lib/useListParams'

import { SUPPLIER_SORT, type Supplier, type SupplierFilters } from './api'

type Props = {
  params: ReturnType<typeof useListParams<keyof SupplierFilters>>
  columns: ColumnsState<Supplier>
}

/** The quick orders; a header click can still sort either way. */
const SORTS = [
  { value: 'name', label: 'suppliers.sorts.name' },
  { value: '-balance', label: 'suppliers.sorts.owed' },
  { value: '-last_activity', label: 'suppliers.sorts.activity' },
] as const

/** Search (name, mobile, code; the server folds Arabic), archived; "clear filters" last. The order apart, at the end. */
export function SuppliersToolbar({ params, columns }: Props) {
  const { t } = useTranslation()
  const { values, update } = params
  const sort = values.sort || SUPPLIER_SORT

  return (
    <DataToolbar
      label={t('list.filters')}
      filtered={params.isFiltered()}
      activeFilters={values.archived ? 1 : 0}
      onClear={() => params.clear(['sort'])}
      search={
        <SearchInput
          label={t('suppliers.search')}
          placeholder={t('placeholders.supplierSearch')}
          value={values.q}
          onChange={(q) => update({ q })}
        />
      }
      filters={
        <FilterSelect
          label={t('suppliers.status')}
          value={values.archived}
          allLabel={t('suppliers.activeOnly')}
          options={[{ value: '1', label: t('suppliers.archivedOnly') }]}
          onChange={(archived) => update({ archived })}
        />
      }
      end={
        <>
          <Select
            aria-label={t('suppliers.sort')}
            prefix={t('suppliers.sort')}
            size="sm"
            value={SORTS.some((option) => option.value === sort) ? sort : ''}
            placeholder={t('list.sortBy')}
            options={SORTS.map((option) => ({ value: option.value, label: t(option.label) }))}
            onChange={(next) => update({ sort: next === SUPPLIER_SORT ? '' : next })}
          />
          <ColumnsMenu columns={columns} />
        </>
      }
    />
  )
}
