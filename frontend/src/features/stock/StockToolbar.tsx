import { useTranslation } from 'react-i18next'

import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import type { ColumnsState } from '@/components/data/columns'
import { DataToolbar } from '@/components/data/DataToolbar'
import { FilterSelect } from '@/components/data/FilterSelect'
import { SearchInput } from '@/components/data/SearchInput'
import { Segmented } from '@/components/ui/segmented'
import { useAllBrands } from '@/lib/brands'
import type { useListParams } from '@/lib/useListParams'
import { KINDS } from '@/lib/variants'

import { STATUSES, STOCK_FILTERS, type StockList, type StockRow } from './api'

type Props = {
  params: ReturnType<typeof useListParams<(typeof STOCK_FILTERS)[number]>>
  columns: ColumnsState<StockRow>
  /** From the list's answer; undefined until it comes. */
  counts?: StockList['meta']['counts']
}

/** Search (a scanner's barcode too) and status with its counts in view; kind and brand behind "Filters"; Clear last. */
export function StockToolbar({ params, columns, counts }: Props) {
  const { t } = useTranslation()
  const { values, update } = params
  const brands = useAllBrands()
  const active = [values.status, values.kind, values.brand_id].filter(Boolean).length

  return (
    <DataToolbar
      label={t('list.filters')}
      filtered={params.isFiltered()}
      activeFilters={active}
      onClear={() => params.clear(['sort'])}
      search={
        <SearchInput
          label={t('stock.search')}
          placeholder={t('placeholders.productSearch')}
          value={values.q}
          onChange={(q) => update({ q })}
          // Enter applies at once: a scanned barcode shows its row.
          onEnter={(q) => update({ q })}
        />
      }
      filters={
        <Segmented
          label={t('catalog.stockFilter')}
          value={values.status}
          onChange={(status) => update({ status })}
          options={[
            { value: '', label: t('list.all') },
            ...STATUSES.map((status) => ({
              value: status,
              label: (
                <>
                  {t(`catalog.stockStatus.${status}`)}{' '}
                  {counts && <span className="tabular-nums">{counts[status]}</span>}
                </>
              ),
            })),
          ]}
        />
      }
      moreActive={[values.kind, values.brand_id].filter(Boolean).length}
      more={
        <>
          <FilterSelect
            label={t('catalog.kind')}
            value={values.kind}
            options={KINDS.map((kind) => ({ value: kind, label: t(`catalog.kinds.${kind}`) }))}
            onChange={(kind) => update({ kind })}
          />
          <FilterSelect
            label={t('catalog.brand')}
            value={values.brand_id}
            searchable
            options={(brands.data ?? []).map((brand) => ({ value: brand.id, label: brand.name }))}
            onChange={(brand_id) => update({ brand_id })}
          />
        </>
      }
      end={<ColumnsMenu columns={columns} />}
    />
  )
}
