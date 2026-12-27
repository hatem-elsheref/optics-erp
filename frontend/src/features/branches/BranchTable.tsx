import { PencilIcon, PowerIcon, PowerOffIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { RowActions, type RowAction } from '@/components/data/RowActions'
import { SortableHead } from '@/components/data/SortableHead'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/lib/session'
import { nextSort } from '@/lib/useListParams'
import { cn } from '@/lib/utils'

import { BRANCH_SORT, type Branch } from './api'
import { DeactivateDialog } from './DeactivateDialog'
import { useSetBranchActive } from './hooks'

type Props = {
  branches: Branch[]
  sort: string
  onSort: (sort: string) => void
  /** The rows are the last search's while the new one is read. */
  stale?: boolean
  /** `opener` gets the focus back when the sheet closes. */
  onEdit: (branch: Branch, opener: HTMLElement) => void
}

/** A row takes the focus, and Enter on it edits. */
export function BranchTable({ branches, sort, onSort, stale, onEdit }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const toggle = useSetBranchActive()
  const [closing, setClosing] = useState<{ branch: Branch; opener: HTMLElement } | null>(null)
  const canManage = can('branches.manage')
  // Reopening a closed branch takes `branches.all` (backend `BranchPolicy`).
  const canToggle = (branch: Branch) => canManage && (branch.is_active || can('branches.all'))
  const sortBy = (field: string) => onSort(nextSort(sort, field, BRANCH_SORT))

  const actions = (branch: Branch): RowAction[] => {
    if (!canManage) return []
    const list: RowAction[] = [
      { label: t('common.edit'), icon: PencilIcon, onSelect: (opener) => onEdit(branch, opener) },
    ]
    if (canToggle(branch)) {
      list.push({
        label: t(branch.is_active ? 'branches.deactivate' : 'branches.activate'),
        icon: branch.is_active ? PowerOffIcon : PowerIcon,
        destructive: branch.is_active,
        busy: toggle.isPending,
        separated: true,
        // Closing is confirmed first; reopening is one step.
        onSelect: (opener) => {
          if (toggle.isPending) return
          if (branch.is_active) setClosing({ branch, opener })
          else toggle.mutate({ id: branch.id, active: true })
        },
      })
    }
    return list
  }

  return (
    <>
      <Table className={cn('transition-opacity', stale && 'opacity-60')}>
        <TableHeader>
          <TableRow>
            <SortableHead field="code" sort={sort} fallback={BRANCH_SORT} onSort={sortBy}>
              {t('branches.code')}
            </SortableHead>
            <SortableHead field="name" sort={sort} fallback={BRANCH_SORT} onSort={sortBy}>
              {t('branches.name')}
            </SortableHead>
            <TableHead className="max-sm:hidden">{t('branches.phone')}</TableHead>
            <TableHead className="max-md:hidden">{t('branches.address')}</TableHead>
            <TableHead>{t('branches.status')}</TableHead>
            {canManage && (
              <TableHead className="w-12">
                <span className="sr-only">{t('branches.actions')}</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {branches.map((branch) => (
            <TableRow
              key={branch.id}
              tabIndex={canManage ? 0 : undefined}
              onKeyDown={(event) => {
                if (canManage && event.key === 'Enter' && event.target === event.currentTarget) {
                  event.preventDefault()
                  onEdit(branch, event.currentTarget)
                }
              }}
            >
              <TableCell>
                <span
                  dir="ltr"
                  className="inline-flex h-6 items-center rounded-md border bg-muted/60 px-2 font-mono text-xs font-semibold tracking-wide"
                >
                  {branch.code}
                </span>
              </TableCell>
              <TableCell className="font-semibold">{branch.name}</TableCell>
              <TableCell className="text-muted-foreground tabular-nums max-sm:hidden">
                <span dir="ltr">{branch.phone}</span>
              </TableCell>
              <TableCell className="max-w-64 truncate text-muted-foreground max-md:hidden">{branch.address}</TableCell>
              <TableCell>
                <Badge tone={branch.is_active ? 'success' : 'neutral'} dot>
                  {t(branch.is_active ? 'branches.active' : 'branches.inactive')}
                </Badge>
              </TableCell>
              {canManage && (
                <TableCell className="px-2 text-end">
                  <RowActions label={t('list.rowActions', { name: branch.name })} actions={actions(branch)} />
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {closing && (
        <DeactivateDialog
          branch={closing.branch}
          returnFocus={closing.opener}
          onClose={() => setClosing(null)}
          onConfirm={() => toggle.mutate({ id: closing.branch.id, active: false })}
        />
      )}
    </>
  )
}
