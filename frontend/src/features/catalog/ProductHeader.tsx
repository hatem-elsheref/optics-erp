import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CopyButton } from '@/components/CopyButton'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Product } from './api'
import { productPath } from './format'
import { useSetProductArchived } from './hooks'

/** Which product this is (name, code, kind, brand), and archive or restore with `products.manage`. */
export function ProductHeader({ product }: { product: Product }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const branchId = useActiveBranch()
  const archive = useSetProductArchived()
  const [confirming, setConfirming] = useState<HTMLElement | null>(null)
  const archived = product.archived_at !== null
  const change = (next: boolean) =>
    branchId !== null && archive.mutate({ id: product.id, name: product.name, archived: next, branchId })

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1.5">
        <h1 className="break-words text-2xl font-extrabold tracking-tight">
          <bdi>{product.name}</bdi>
        </h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-0.5">
            <span dir="ltr" className="font-mono text-xs tabular-nums">
              {product.code}
            </span>
            <CopyButton value={product.code} label={t('catalog.code')} />
          </span>
          <Badge tone="outline">{t(`catalog.kinds.${product.kind}`)}</Badge>
          {product.brand && <bdi>{product.brand.name}</bdi>}
          {archived && <Badge tone="neutral">{t('catalog.archived')}</Badge>}
        </div>
      </div>
      {can('products.manage') && (
        <Button asChild variant="outline">
          <Link to={`${productPath(product)}/edit`}>
            <PencilIcon aria-hidden />
            {t('common.edit')}
          </Link>
        </Button>
      )}
      {can('products.manage') && (
        <Button
          variant={archived ? 'outline' : 'destructive-ghost'}
          aria-disabled={archive.isPending || undefined}
          onClick={(event) => {
            if (archive.isPending) return
            if (archived) change(false)
            else setConfirming(event.currentTarget)
          }}
        >
          {archived ? <ArchiveRestoreIcon aria-hidden /> : <ArchiveIcon aria-hidden />}
          {t(archived ? 'catalog.restore' : 'catalog.archive')}
        </Button>
      )}
      {confirming && (
        <ConfirmDialog
          title={t('catalog.archiveTitle', { name: product.name })}
          body={t('catalog.archiveBody')}
          action={t('catalog.archive')}
          returnFocus={confirming}
          onClose={() => setConfirming(null)}
          onConfirm={() => change(true)}
        />
      )}
    </div>
  )
}
