import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { RowAction } from '@/components/data/RowActions'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Product, Variant } from './api'
import { isolatedName } from './format'
import { useUpdateVariant } from './hooks'
import { VariantSheet } from './VariantSheet'

type Open = { variant: Variant; opener: HTMLElement; what: 'edit' | 'archive' }

/** The ⋮ actions of a variant row (edit, archive, restore) and what they open. */
export function useVariantActions(product: Product) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const update = useUpdateVariant()
  const [open, setOpen] = useState<Open | null>(null)
  const name = (variant: Variant) => isolatedName(variant, product.kind, t('catalog.variants.default'))
  const archive = (variant: Variant, archived: boolean) => {
    if (branchId !== null && !update.isPending) update.mutate({ id: variant.id, change: { archived }, branchId })
  }

  // Of an archived product nothing changes; a variant of it can still be archived (`UpdateVariant`).
  const actions = (variant: Variant): RowAction[] => {
    const edit: RowAction = {
      label: t('common.edit'),
      icon: PencilIcon,
      onSelect: (opener) => setOpen({ variant, opener, what: 'edit' }),
    }
    const toggle: RowAction = variant.archived_at
      ? {
          label: t('catalog.restore'),
          icon: ArchiveRestoreIcon,
          busy: update.isPending,
          onSelect: () => archive(variant, false),
        }
      : {
          label: t('catalog.archive'),
          icon: ArchiveIcon,
          destructive: true,
          onSelect: (opener) => setOpen({ variant, opener, what: 'archive' }),
        }
    if (!product.archived_at) return [edit, toggle]
    return variant.archived_at ? [] : [toggle]
  }

  const close = () => setOpen(null)
  const dialog =
    open?.what === 'edit' ? (
      <VariantSheet variant={open.variant} name={name(open.variant)} returnFocus={open.opener} onClose={close} />
    ) : open ? (
      <ConfirmDialog
        title={t('catalog.archiveTitle', { name: name(open.variant) })}
        body={t('catalog.variants.archiveBody')}
        action={t('catalog.archive')}
        returnFocus={open.opener}
        onClose={close}
        onConfirm={() => archive(open.variant, true)}
      />
    ) : null

  return { actions, dialog }
}
