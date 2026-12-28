import { BarcodeIcon, LayersIcon, PrinterIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { Pager } from '@/components/data/Pager'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { usePageSize } from '@/lib/pageSize'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Product, Variant } from './api'
import { useGenerateBarcodes } from './hooks'
import { useVariantActions } from './useVariantActions'
import { useVariantColumns } from './useVariantColumns'

const rowId = (variant: Variant) => variant.id

/**
 * The product's variants with this branch's stock. The product carries them all, so they are paged here. Ticked ones
 * can have labels printed (`/labels`).
 */
export function VariantsTable({ product }: { product: Product }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [perPage, setPerPage] = usePageSize()
  const [asked, setPage] = useState(1)

  const { can } = useAuth()
  const manage = can('products.manage')
  const branchId = useActiveBranch()
  const generate = useGenerateBarcodes()
  const row = useVariantActions(product)

  const total = product.variants.length
  // "Select all" leaves archived variants out: they are not on the shelf to be labelled.
  const active = product.variants.filter((variant) => !variant.archived_at)
  const allActive = active.length > 0 && active.every((variant) => selected.has(variant.id))
  const unlabelled = !product.archived_at && active.some((variant) => !variant.barcode)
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
    useVariantColumns({
      product,
      selected,
      onSelect: (id, on) => select([id], on),
      actions: manage ? row.actions : undefined,
    }),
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
            checked={allActive ? true : selected.size > 0 ? 'indeterminate' : false}
            onCheckedChange={() =>
              allActive ? select(product.variants.map(rowId), false) : select(active.map(rowId), true)
            }
          />
          {t('catalog.variants.selectAll')}
          {selected.size > 0 && (
            <span className="text-muted-foreground">{t('catalog.variants.selected', { count: selected.size })}</span>
          )}
        </label>
        <div className="flex flex-wrap gap-2">
          {manage && unlabelled && (
            <Button
              variant="outline"
              loading={generate.isPending}
              aria-disabled={generate.isPending || undefined}
              onClick={() => {
                if (branchId !== null && !generate.isPending) generate.mutate({ productId: product.id, branchId })
              }}
            >
              <BarcodeIcon aria-hidden />
              {t('catalog.variants.generate')}
            </Button>
          )}
          <Button variant="outline" onClick={print} disabled={selected.size === 0}>
            <PrinterIcon aria-hidden />
            {t('catalog.variants.print')}
          </Button>
        </div>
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
      {row.dialog}
    </div>
  )
}
