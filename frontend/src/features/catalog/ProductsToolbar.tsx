import { useTranslation } from 'react-i18next'

import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import type { ColumnsState } from '@/components/data/columns'
import { DataToolbar } from '@/components/data/DataToolbar'
import { FilterSelect } from '@/components/data/FilterSelect'
import { SearchInput } from '@/components/data/SearchInput'
import { useAllBrands } from '@/lib/brands'
import type { useListParams } from '@/lib/useListParams'

import { KINDS, PRODUCT_FILTERS, type ProductRow } from './api'

type Props = {
  params: ReturnType<typeof useListParams<(typeof PRODUCT_FILTERS)[number]>>
  columns: ColumnsState<ProductRow>
  /** Enter in the search box: what a scanner sends after a barcode. */
  onScan: (text: string) => void
}

/** Search, kind and stock here in view; brand and archived behind "Filters"; "clear filters" last. */
export function ProductsToolbar({ params, columns, onScan }: Props) {
  const { t, i18n } = useTranslation()
  const { values, update } = params
  const list = new Intl.ListFormat(i18n.language, { type: 'unit' })
  const brands = useAllBrands()
  const more = [values.brand_id, values.archived].filter(Boolean).length
  const active = [values.kind, values.stock].filter(Boolean).length + more

  return (
    <DataToolbar
      label={t('list.filters')}
      filtered={params.isFiltered()}
      activeFilters={active}
      onClear={() => params.clear()}
      search={
        <SearchInput
          label={t('catalog.search')}
          placeholder={t('placeholders.productSearch')}
          value={values.q}
          onChange={(q) => update({ q })}
          onEnter={onScan}
        />
      }
      filters={
        <>
          <FilterSelect
            label={t('catalog.kind')}
            value={values.kind}
            options={KINDS.map((kind) => ({ value: kind, label: t(`catalog.kinds.${kind}`) }))}
            onChange={(kind) => update({ kind })}
          />
          <FilterSelect
            label={t('catalog.stockFilter')}
            value={values.stock}
            options={(['in', 'low', 'out'] as const).map((stock) => ({
              value: stock,
              label: t(`catalog.stockStatus.${stock}`),
            }))}
            onChange={(stock) => update({ stock })}
          />
        </>
      }
      moreActive={more}
      more={
        <>
          <FilterSelect
            label={t('catalog.brand')}
            value={values.brand_id}
            searchable
            options={(brands.data ?? []).map((brand) => ({
              value: brand.id,
              label: brand.name,
              hint: list.format(brand.kinds.map((kind) => t(`catalog.kinds.${kind}`))),
            }))}
            onChange={(brand_id) => update({ brand_id })}
          />
          <FilterSelect
            label={t('catalog.status')}
            value={values.archived}
            allLabel={t('catalog.activeOnly')}
            options={[{ value: '1', label: t('catalog.archivedOnly') }]}
            onChange={(archived) => update({ archived })}
          />
        </>
      }
      end={<ColumnsMenu columns={columns} />}
    />
  )
}
