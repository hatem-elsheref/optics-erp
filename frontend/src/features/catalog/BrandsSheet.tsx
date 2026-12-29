import { PencilIcon, PlusIcon, SearchIcon, SearchXIcon, TagIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { useAllBrands } from '@/lib/brands'
import { matches } from '@/lib/match'
import { useAuth } from '@/lib/session'

import type { Brand } from './api'
import { BrandFormSheet } from './BrandFormSheet'

type Props = { onClose: () => void; returnFocus: HTMLElement | null }

/** Every brand with the kinds it is for; whoever manages products adds brands and changes their kinds here. */
export function BrandsSheet({ onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const brands = useAllBrands()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<{ brand?: Brand; opener: HTMLElement | null } | null>(null)
  const manage = can('products.manage')
  const shown = (brands.data ?? []).filter((brand) => matches({ label: brand.name }, query))

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="end"
        showClose
        className="w-[min(32rem,calc(100vw-1rem))] gap-0"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus?.focus()
        }}
      >
        <header className="flex flex-col gap-4 border-b px-6 pt-5 pb-4">
          <div className="pe-10">
            <SheetTitle className="text-lg">{t('catalog.brands.title')}</SheetTitle>
            <SheetDescription className="mt-0.5">{t('catalog.brands.hint')}</SheetDescription>
          </div>
          <div className="flex items-center gap-2">
            <Input
              icon={SearchIcon}
              type="search"
              placeholder={t('placeholders.brandSearch')}
              aria-label={t('catalog.brands.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="flex-1"
            />
            {manage && (
              <Button onClick={(event) => setEditing({ opener: event.currentTarget })}>
                <PlusIcon aria-hidden />
                {t('catalog.brands.add')}
              </Button>
            )}
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {brands.isPending && <RowsSkeleton rows={6} rowClass="h-14" label={t('common.loading')} />}
          {brands.isError && (
            <EmptyState
              tone="danger"
              title={t('catalog.brands.failed')}
              action={
                <Button variant="outline" onClick={() => void brands.refetch()}>
                  {t('common.retry')}
                </Button>
              }
            />
          )}
          {brands.data?.length === 0 && (
            <EmptyState icon={TagIcon} title={t('catalog.brands.empty')} description={t('catalog.brands.emptyHint')} />
          )}
          {brands.data && brands.data.length > 0 && shown.length === 0 && (
            <EmptyState icon={SearchXIcon} title={t('catalog.brands.noMatch')} bare />
          )}
          <ul className="flex flex-col divide-y">
            {shown.map((brand) => (
              <li key={brand.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">
                    <bdi>{brand.name}</bdi>
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {brand.kinds.map((kind) => (
                      <Badge key={kind}>{t(`catalog.kinds.${kind}`)}</Badge>
                    ))}
                  </div>
                </div>
                {manage && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('catalog.brands.editOf', { name: brand.name })}
                    onClick={(event) => setEditing({ brand, opener: event.currentTarget })}
                  >
                    <PencilIcon aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
        {editing && (
          <BrandFormSheet brand={editing.brand} returnFocus={editing.opener} onClose={() => setEditing(null)} />
        )}
      </SheetContent>
    </Sheet>
  )
}
