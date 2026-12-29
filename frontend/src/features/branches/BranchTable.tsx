import { PencilIcon, PowerIcon, PowerOffIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { Column } from '@/components/data/columns'
import { RowActions, type RowAction } from '@/components/data/RowActions'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/session'

import type { Branch } from './api'

type Handlers = {
  /** `opener` gets the focus back when the sheet closes. */
  onEdit: (branch: Branch, opener: HTMLElement) => void
  onToggle: (branch: Branch, opener: HTMLElement) => void
  busy: boolean
}

/** The branch table's columns. Code and name sort; the ⋮ menu edits and closes or reopens. */
export function useBranchColumns({ onEdit, onToggle, busy }: Handlers): Column<Branch>[] {
  const { t } = useTranslation()
  const { can } = useAuth()
  const canManage = can('branches.manage')
  // Reopening a closed branch takes `branches.all` (backend `BranchPolicy`).
  const canToggle = (branch: Branch) => canManage && (branch.is_active || can('branches.all'))

  const actions = (branch: Branch): RowAction[] => {
    const list: RowAction[] = [
      { label: t('common.edit'), icon: PencilIcon, onSelect: (opener) => onEdit(branch, opener) },
    ]
    if (canToggle(branch)) {
      list.push({
        label: t(branch.is_active ? 'branches.deactivate' : 'branches.activate'),
        icon: branch.is_active ? PowerOffIcon : PowerIcon,
        destructive: branch.is_active,
        busy,
        separated: true,
        onSelect: (opener) => onToggle(branch, opener),
      })
    }
    return list
  }

  const columns: Column<Branch>[] = [
    {
      id: 'code',
      header: t('branches.code'),
      sort: 'code',
      cell: (branch) => (
        <span
          dir="ltr"
          className="inline-flex h-6 items-center rounded-md border bg-muted/60 px-2 font-mono text-xs font-medium tracking-wide"
        >
          {branch.code}
        </span>
      ),
    },
    {
      id: 'name',
      header: t('branches.name'),
      sort: 'name',
      className: 'font-medium',
      cell: (branch) =>
        branch.kind === 'warehouse' ? (
          <span className="inline-flex items-center gap-2">
            {branch.name}
            <Badge tone="outline">{t('branches.kinds.warehouse')}</Badge>
          </span>
        ) : (
          branch.name
        ),
    },
    {
      id: 'phone',
      header: t('branches.phone'),
      hideBelow: 'sm',
      hideable: true,
      className: 'text-muted-foreground tabular-nums',
      cell: (branch) => (branch.phone ? <span dir="ltr">{branch.phone}</span> : '—'),
    },
    {
      id: 'address',
      header: t('branches.address'),
      hideBelow: 'md',
      hideable: true,
      className: 'max-w-64 truncate text-muted-foreground',
      cell: (branch) => branch.address ?? '—',
    },
    {
      id: 'status',
      header: t('branches.status'),
      hideable: true,
      cell: (branch) => (
        <Badge tone={branch.is_active ? 'success' : 'neutral'} dot>
          {t(branch.is_active ? 'branches.active' : 'branches.inactive')}
        </Badge>
      ),
    },
  ]
  if (canManage) {
    columns.push({
      id: 'actions',
      header: t('branches.actions'),
      srHeader: true,
      className: 'w-12 px-2 text-end',
      cell: (branch) => <RowActions label={t('list.rowActions', { name: branch.name })} actions={actions(branch)} />,
    })
  }
  return columns
}
