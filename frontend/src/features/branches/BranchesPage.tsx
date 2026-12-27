import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'

import type { Branch } from './api'
import { BranchForm } from './BranchForm'
import { BranchTable } from './BranchTable'
import { useBranches } from './hooks'

/** The open dialog: which branch (none for a new one) and what opened it. */
type Editing = { branch?: Branch; opener: HTMLElement }

export function BranchesPage() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const [editing, setEditing] = useState<Editing | null>(null)
  const list = useBranches()
  const branches = list.data?.pages.flatMap((page) => page.data)
  // The backend asks for both to create.
  const canCreate = can('branches.manage') && can('branches.all')

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('nav.branches')}</h1>
        {canCreate && (
          <Button onClick={(event) => setEditing({ opener: event.currentTarget })}>
            <PlusIcon aria-hidden />
            {t('branches.add')}
          </Button>
        )}
      </div>

      {branches && branches.length > 0 && (
        <BranchTable branches={branches} onEdit={(branch, opener) => setEditing({ branch, opener })} />
      )}
      {branches?.length === 0 && <p className="text-muted-foreground">{t('branches.empty')}</p>}

      <ListStatus list={list} />

      {editing && <BranchForm branch={editing.branch} returnFocus={editing.opener} onClose={() => setEditing(null)} />}
    </div>
  )
}
