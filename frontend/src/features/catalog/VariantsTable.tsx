import { LayersIcon, PrinterIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { Pager } from '@/components/data/Pager'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { usePageSize } from '@/lib/pageSize'

import type { Product, Variant } from './api'
import { useProductStock } from './hooks'
import { useVariantColumns } from './useVariantColumns'

const rowId = (variant: Variant) => variant.id

/**
 * The product's variants with this branch's stock. The product carries them all, so they are paged here. Ticked ones
 * can have labels printed (`/labels`).
 */
export function VariantsTable({ product }: { product: Product }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const stock = useProductStock(product)
  const levels = useMemo(() => stock.data && new Map(stock.data.map((row) => [row.variant.id, row])), [stock.data])
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [perPage, setPerPage] = usePageSize()
  const [asked, setPage] = useState(1)

  const total = product.variants.length
  const last = Math.max(1, Math.ceil(total / perPage))
  const page = Math.min(asked, last)
  const from = (page - 1) * perPage
  const rows = product.variants.slice(from, from + perPage)

  const select = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })
  const columns = useColumns(
    'product-variants',
    useVariantColumns({ product, levels, selected, onSelect: (id, on) => select([id], on) }),
    rows,
    rowId,
  )

  if (total === 0) {
    return <EmptyState icon={LayersIcon} title={t('catalog.variants.empty')} />
  }

  const print = () => {
    const ids = product.variants.filter((variant) => selected.has(variant.id)).map(rowId)
    const query = new URLSearchParams({ variants: ids.join(','), qty: ids.map(() => '1').join(',') })
    void navigate(`/labels?${query}`)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={selected.size === total ? true : selected.size > 0 ? 'indeterminate' : false}
            onCheckedChange={() => select(product.variants.map(rowId), selected.size < total)}
          />
          {t('catalog.variants.selectAll')}
          {selected.size > 0 && (
            <span className="text-muted-foreground">{t('catalog.variants.selected', { count: selected.size })}</span>
          )}
        </label>
        <Button variant="outline" onClick={print} disabled={selected.size === 0}>
          <PrinterIcon aria-hidden />
          {t('catalog.variants.print')}
        </Button>
      </div>
      <DataTable
        columns={columns}
        label={t('catalog.tabs.variants')}
        cards
        footer={
          <Pager
            meta={{
              current_page: page,
              last_page: last,
              per_page: perPage,
              total,
              from: from + 1,
              to: from + rows.length,
            }}
            onPage={setPage}
            perPage={perPage}
            onPerPage={(size) => {
              setPerPage(size)
              setPage(1)
            }}
          />
        }
      />
    </div>
  )
}
