import { ArrowRightIcon, CloudOffIcon, PackageXIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { CardSkeleton, RowsSkeleton } from '@/components/ui/skeleton'

import type { Product } from './api'
import { useProduct } from './hooks'
import { ProductForm } from './ProductForm'

/** `/products/new` (`?barcode=` starts the first variant with it). The route asks for `products.manage`. */
export function NewProductPage() {
  const [params] = useSearchParams()
  return <ProductForm product={null} barcode={params.get('barcode') ?? ''} />
}

/** `/products/:id/edit`. The form starts from the product as first read: a later refetch must not take typing away. */
export function EditProductPage() {
  const { id = '' } = useParams()
  return <Edit key={id} id={id} />
}

function Edit({ id }: { id: string }) {
  const { t } = useTranslation()
  const query = useProduct(id)
  const [first, setFirst] = useState<Product | null>(null)
  if (query.data && !first) setFirst(query.data)

  if (first) return <ProductForm product={first} />

  const missing = query.error instanceof ApiError && query.error.status === 404
  return (
    <div className="flex flex-col gap-5">
      <Button asChild variant="ghost" size="sm" className="self-start ps-2">
        <Link to={screens.products.path}>
          <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
          {t('nav.products')}
        </Link>
      </Button>
      {query.isError ? (
        <EmptyState
          tone={missing ? 'neutral' : 'danger'}
          icon={missing ? PackageXIcon : CloudOffIcon}
          title={missing ? t('catalog.notFound') : errorMessage(query.error)}
          description={missing ? t('catalog.notFoundHint') : t('list.failedHint')}
          action={
            !missing && (
              <Button variant="outline" onClick={() => void query.refetch()}>
                {t('common.retry')}
              </Button>
            )
          }
        />
      ) : (
        <>
          <RowsSkeleton rows={1} rowClass="h-16 rounded-2xl" />
          <CardSkeleton count={2} className="grid-cols-1" />
        </>
      )}
    </div>
  )
}
