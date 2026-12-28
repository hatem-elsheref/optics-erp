import { ArrowRightIcon, CloudOffIcon, PackageXIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { CardSkeleton, RowsSkeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { BranchStock } from './BranchStock'
import { useProduct } from './hooks'
import { Movements } from './Movements'
import { ProductHeader } from './ProductHeader'
import { ProductOverview } from './ProductOverview'
import { VariantsTable } from './VariantsTable'

const TABS = ['overview', 'variants', 'stock', 'movements'] as const
type Tab = (typeof TABS)[number]

function Back() {
  const { t } = useTranslation()
  return (
    <Button asChild variant="ghost" size="sm" className="self-start ps-2">
      <Link to={screens.products.path}>
        <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
        {t('nav.products')}
      </Link>
    </Button>
  )
}

/** A product: what it is, its variants and their stock. Tab in the URL; a lens ordered from the lab has no stock. */
export function ProductPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const query = useProduct(id)
  const [params, setParams] = useSearchParams()
  const product = query.data

  if (!product) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    return (
      <div className="flex flex-col gap-5">
        <Back />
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
            <RowsSkeleton rows={1} rowClass="h-28 rounded-2xl" />
            <CardSkeleton count={2} className="xl:grid-cols-2" />
          </>
        )}
      </div>
    )
  }

  const tabs: readonly Tab[] = product.stock_mode === 'ordered' ? ['overview'] : TABS
  const asked = params.get('tab') as Tab | null
  const tab: Tab = asked && tabs.includes(asked) ? asked : 'overview'

  return (
    <div className="flex flex-col gap-5">
      <Back />
      <ProductHeader product={product} />
      <Tabs
        value={tab}
        // The picked variant and branch stay; the page number belongs to one tab's list.
        onValueChange={(next) =>
          setParams(
            (current) => {
              const out = new URLSearchParams(current)
              if (next === 'overview') out.delete('tab')
              else out.set('tab', next)
              out.delete('page')
              return out
            },
            { replace: true },
          )
        }
        className="flex flex-col gap-5"
      >
        <TabsList className="overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
          {tabs.map((value) => (
            <TabsTrigger key={value} value={value} className="shrink-0">
              {t(`catalog.tabs.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <ProductOverview product={product} />
        </TabsContent>
        {tabs.length > 1 && (
          <>
            <TabsContent value="variants">
              <VariantsTable product={product} />
            </TabsContent>
            <TabsContent value="stock">
              <BranchStock product={product} />
            </TabsContent>
            <TabsContent value="movements">
              <Movements product={product} />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
