import { ArchiveIcon, ArchiveRestoreIcon, ExternalLinkIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { RowActions, type RowAction } from '@/components/data/RowActions'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/session'
import { dayLabel } from '@/lib/time'
import { moneyHeader } from '@/lib/moneyHeader'

import type { Supplier } from './api'
import { supplierPath } from './format'
import { Balance } from './Money'

type Handlers = {
  /** Archive (confirmed first) or restore; `opener` gets the focus back. */
  onArchive: (supplier: Supplier, opener: HTMLElement) => void
  busy: boolean
}

/** The suppliers table: name and code (opens the account), phone, balance, last activity, the ⋮ menu. */
export function useSupplierColumns({ onArchive, busy }: Handlers): Column<Supplier>[] {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  const canManage = can('suppliers.manage')

  const actions = (supplier: Supplier): RowAction[] => {
    const list: RowAction[] = [{ label: t('suppliers.open'), icon: ExternalLinkIcon, to: supplierPath(supplier) }]
    if (canManage) {
      const archived = supplier.archived_at !== null
      list.push({
        label: t(archived ? 'suppliers.restore' : 'suppliers.archive'),
        icon: archived ? ArchiveRestoreIcon : ArchiveIcon,
        destructive: !archived,
        busy,
        separated: true,
        onSelect: (opener) => onArchive(supplier, opener),
      })
    }
    return list
  }

  return [
    {
      id: 'name',
      header: t('suppliers.name'),
      sort: 'name',
      card: 'title',
      cell: (supplier) => (
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 leading-tight">
            <Link
              to={supplierPath(supplier)}
              className="block truncate font-medium transition-colors hover:text-primary"
            >
              {supplier.name}
            </Link>
            <span dir="ltr" className="block text-xs text-muted-foreground tabular-nums">
              {supplier.code}
            </span>
          </div>
          {supplier.archived_at && <Badge tone="neutral">{t('suppliers.archived')}</Badge>}
        </div>
      ),
    },
    {
      id: 'mobile',
      header: t('suppliers.mobile'),
      hideable: true,
      hideBelow: 'sm',
      cell: (supplier) =>
        supplier.mobile ? (
          <span dir="ltr" className="tabular-nums">
            {supplier.mobile}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: 'last_activity',
      header: t('suppliers.lastActivity'),
      sort: 'last_activity',
      hideBelow: 'md',
      hideable: true,
      className: 'text-sm text-muted-foreground whitespace-nowrap',
      cell: (supplier) =>
        supplier.last_activity_on ? dayLabel(i18n.language, supplier.last_activity_on) : t('suppliers.never'),
    },
    {
      id: 'balance',
      header: moneyHeader(t, t('suppliers.balance')),
      sort: 'balance',
      numeric: true,
      card: 'fact',
      cell: (supplier) => <Balance value={supplier.balance} />,
    },
    {
      id: 'actions',
      header: t('suppliers.actions'),
      srHeader: true,
      card: 'end',
      className: 'w-12 px-2 text-end',
      cell: (supplier) => (
        <RowActions label={t('list.rowActions', { name: supplier.name })} actions={actions(supplier)} />
      ),
    },
  ]
}
