import { PackageIcon, PlusIcon, TagIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListEmpty } from '@/components/data/ListEmpty'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/lib/session'
import { useListParams } from '@/lib/useListParams'

import { PRODUCT_FILTERS, type ProductRow } from './api'
import { BrandsSheet } from './BrandsSheet'
import { productPath } from './format'
import { useProducts } from './hooks'
import { useProductColumns } from './ProductsTable'
import { ProductsToolbar } from './ProductsToolbar'
import { useScanToOpen } from './useScanToOpen'

const rowId = (product: ProductRow) => product.id

/** The catalog: find a product by name, code or barcode. The route asks for `products.view`. */
export function ProductsPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const navigate = useNavigate()
  const params = useListParams(PRODUCT_FILTERS)
  const list = useProducts(params.request)
  const products = list.data?.data
  const scan = useScanToOpen()
  const columns = useColumns('products', useProductColumns(), products ?? [], rowId)
  const [brandsFrom, setBrandsFrom] = useState<HTMLElement | null | undefined>(undefined)

  const add = can('products.manage') && (
    <Button asChild>
      <Link to="/products/new" data-new-item aria-keyshortcuts="n">
        <PlusIcon aria-hidden />
        {t('catalog.add')}
      </Link>
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t('nav.products')}
        description={t('catalog.description')}
        actions={
          <>
            <Button variant="outline" onClick={(event) => setBrandsFrom(event.currentTarget)}>
              <TagIcon aria-hidden />
              {t('catalog.brands.title')}
            </Button>
            {add}
          </>
        }
      />
      {brandsFrom !== undefined && <BrandsSheet returnFocus={brandsFrom} onClose={() => setBrandsFrom(undefined)} />}
      <ProductsToolbar params={params} columns={columns} onScan={(text) => void scan(text)} />

      {products && products.length > 0 && (
        <DataTable
          columns={columns}
          label={t('nav.products')}
          stale={list.isPlaceholderData}
          onRowEnter={(product) => void navigate(productPath(product))}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {products?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={params.isFiltered()}
          onClear={() => params.clear()}
          icon={PackageIcon}
          title={t('catalog.empty')}
          description={t('catalog.emptyHint')}
          action={add}
        />
      )}
      <ListStatus list={list} paging={params} columns={6} pager={false} />
    </div>
  )
}
