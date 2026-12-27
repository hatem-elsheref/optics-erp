import { PlusIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'

import { useRoleAccess } from './access'
import type { Role } from './api'
import { DeleteRoleDialog } from './DeleteRoleDialog'
import { useRoles } from './hooks'
import { RoleForm } from './RoleForm'
import { RoleTable } from './RoleTable'

export function RolesPage() {
  const { t } = useTranslation()
  const { canWrite } = useRoleAccess()
  const heading = useRef<HTMLHeadingElement>(null)
  // The open dialog: which role (none for a new one) and what opened it.
  const [editing, setEditing] = useState<{ role?: Role; opener: HTMLElement } | null>(null)
  const [deleting, setDeleting] = useState<{ role: Role; opener: HTMLElement } | null>(null)
  const list = useRoles()
  const roles = list.data?.pages.flatMap((page) => page.data)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none">
          {t('nav.roles')}
        </h1>
        {canWrite && (
          <Button onClick={(event) => setEditing({ opener: event.currentTarget })}>
            <PlusIcon aria-hidden />
            {t('roles.add')}
          </Button>
        )}
      </div>

      {roles && roles.length > 0 && (
        <RoleTable
          roles={roles}
          onOpen={(role, opener) => setEditing({ role, opener })}
          onDelete={(role, opener) => setDeleting({ role, opener })}
        />
      )}
      {roles?.length === 0 && <p className="text-muted-foreground">{t('roles.empty')}</p>}
      <ListStatus list={list} />

      {editing && <RoleForm role={editing.role} returnFocus={editing.opener} onClose={() => setEditing(null)} />}
      {deleting && (
        <DeleteRoleDialog
          role={deleting.role}
          // A deleted role takes its button with it: the heading stands in.
          returnFocus={() => (deleting.opener.isConnected ? deleting.opener : heading.current)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
