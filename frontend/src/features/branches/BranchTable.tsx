import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/lib/session'

import type { Branch } from './api'
import { DeactivateDialog } from './DeactivateDialog'
import { useSetBranchActive } from './hooks'

type Props = {
  branches: Branch[]
  /** `opener` gets the focus back when the dialog closes. */
  onEdit: (branch: Branch, opener: HTMLElement) => void
}

/** A row takes the focus, and Enter on it edits. */
export function BranchTable({ branches, onEdit }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const toggle = useSetBranchActive()
  const [closing, setClosing] = useState<{ branch: Branch; opener: HTMLElement } | null>(null)
  const canManage = can('branches.manage')
  // Reopening a closed branch takes `branches.all` (backend `BranchPolicy`).
  const canToggle = (branch: Branch) => canManage && (branch.is_active || can('branches.all'))

  // Closing is confirmed first. Buttons stay focusable while a change is on its way, so the keyboard keeps its place.
  const press = (branch: Branch, opener: HTMLElement) => {
    if (toggle.isPending) return
    if (branch.is_active) setClosing({ branch, opener })
    else toggle.mutate({ id: branch.id, active: true })
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('branches.code')}</TableHead>
            <TableHead>{t('branches.name')}</TableHead>
            <TableHead>{t('branches.phone')}</TableHead>
            <TableHead>{t('branches.address')}</TableHead>
            <TableHead>{t('branches.status')}</TableHead>
            {canManage && <TableHead>{t('branches.actions')}</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {branches.map((branch) => (
            <TableRow
              key={branch.id}
              tabIndex={canManage ? 0 : undefined}
              className="outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              onKeyDown={(event) => {
                // Enter on one of the row's buttons is that button's.
                if (canManage && event.key === 'Enter' && event.target === event.currentTarget) {
                  event.preventDefault()
                  onEdit(branch, event.currentTarget)
                }
              }}
            >
              <TableCell>
                <span dir="ltr">{branch.code}</span>
              </TableCell>
              <TableCell>{branch.name}</TableCell>
              <TableCell>
                <span dir="ltr">{branch.phone}</span>
              </TableCell>
              <TableCell>{branch.address}</TableCell>
              <TableCell>{t(branch.is_active ? 'branches.active' : 'branches.inactive')}</TableCell>
              {canManage && (
                <TableCell>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={(event) => onEdit(branch, event.currentTarget)}>
                      {t('common.edit')}
                    </Button>
                    {canToggle(branch) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-disabled={toggle.isPending || undefined}
                        onClick={(event) => press(branch, event.currentTarget)}
                      >
                        {t(branch.is_active ? 'branches.deactivate' : 'branches.activate')}
                      </Button>
                    )}
                  </div>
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
