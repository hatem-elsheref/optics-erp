import { useTranslation } from 'react-i18next'

import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import type { ColumnsState } from '@/components/data/columns'
import { DataToolbar } from '@/components/data/DataToolbar'
import { ExportButton } from '@/components/data/ExportButton'
import { FilterSelect } from '@/components/data/FilterSelect'
import { SearchInput } from '@/components/data/SearchInput'
import type { useListParams } from '@/lib/useListParams'

import type { CustomerFilters, CustomerRow } from './api'

type Props = {
  params: ReturnType<typeof useListParams<keyof CustomerFilters>>
  filtered: boolean
  onClear: () => void
  columns: ColumnsState<CustomerRow>
}

/**
 * Search (the server folds Arabic and every phone form, so nothing is filtered here), then exam due and archived in
 * view, family behind "Filters"; "clear filters" last. Columns and the CSV export at the end.
 */
export function CustomerToolbar({ params, filtered, onClear, columns }: Props) {
  const { t } = useTranslation()
  const { values, sent, update } = params
  const active = [values.due, values.has_family, values.archived].filter(Boolean).length

  return (
    <DataToolbar
      label={t('list.filters')}
      filtered={filtered}
      activeFilters={active}
      onClear={onClear}
      search={
        <SearchInput
          label={t('customers.search')}
          placeholder={t('placeholders.customerSearch')}
          value={values.q}
          onChange={(q) => update({ q })}
        />
      }
      filters={
        <>
          <FilterSelect
            label={t('customers.due')}
            value={values.due}
            options={[
              { value: 'overdue', label: t('customers.dueOverdue') },
              { value: 'this_month', label: t('customers.dueThisMonth') },
            ]}
            onChange={(due) => update({ due })}
          />
          <FilterSelect
            label={t('customers.status')}
            value={values.archived}
            allLabel={t('customers.activeOnly')}
            options={[{ value: '1', label: t('customers.archivedOnly') }]}
            onChange={(archived) => update({ archived })}
          />
        </>
      }
      moreActive={values.has_family ? 1 : 0}
      more={
        <FilterSelect
          label={t('customers.family')}
          value={values.has_family}
          options={[
            { value: '1', label: t('customers.withFamily') },
            { value: '0', label: t('customers.withoutFamily') },
          ]}
          onChange={(has_family) => update({ has_family })}
        />
      }
      end={
        <>
          <ColumnsMenu columns={columns} />
          <ExportButton path="/api/customers/export" params={sent} fallbackName="customers.csv" />
        </>
      }
    />
  )
}
