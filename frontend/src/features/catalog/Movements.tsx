import { ArrowLeftRightIcon, LayersIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { FilterSelect } from '@/components/data/FilterSelect'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { EmptyState } from '@/components/ui/empty-state'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { useListParams } from '@/lib/useListParams'

import type { Movement, Product } from './api'
import { useVariantMovements } from './hooks'
import { useMovementColumns } from './useMovementColumns'
import { VariantPicker } from './VariantPicker'

const rowId = (movement: Movement) => movement.id
const PARAMS = ['variant', 'branch'] as const

/** One variant's movements in one branch (the active one unless another is picked), newest first. */
export function Movements({ product }: { product: Product }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const active = useActiveBranch()
  const params = useListParams(PARAMS)
  const variant = product.variants.find((v) => v.id === params.values.variant) ?? product.variants[0]
  const branchId = params.values.branch || (active ?? '')
  const list = useVariantMovements(variant?.id ?? '', branchId, {
    page: params.request.page,
    per_page: params.request.per_page,
  })
  const columns = useColumns('product-movements', useMovementColumns(), list.data?.data ?? [], rowId)

  if (!variant) return <EmptyState icon={LayersIcon} title={t('catalog.variants.empty')} />

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {product.variants.length > 1 && (
          <VariantPicker product={product} value={variant.id} onChange={(id) => params.update({ variant: id })} />
        )}
        {me.branches.length > 1 && (
          <FilterSelect
            label={t('catalog.branch')}
            value={params.values.branch}
            allLabel={me.branches.find((branch) => branch.id === active)?.name}
            options={me.branches
              .filter((branch) => branch.id !== active)
              .map((branch) => ({ value: branch.id, label: branch.name }))}
            onChange={(branch) => params.update({ branch })}
          />
        )}
      </div>
      {list.data && list.data.data.length > 0 && (
        <DataTable
          columns={columns}
          label={t('catalog.tabs.movements')}
          stale={list.isPlaceholderData}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {list.data?.data.length === 0 && !list.isPlaceholderData && (
        <EmptyState icon={ArrowLeftRightIcon} title={t('catalog.movements.empty')} />
      )}
      {branchId !== '' && <ListStatus list={list} paging={params} columns={6} pager={false} />}
    </div>
  )
}
