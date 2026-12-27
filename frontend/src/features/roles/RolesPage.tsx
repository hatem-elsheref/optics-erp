import { PlusIcon, ShieldIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ListEmpty } from '@/components/data/ListEmpty'
import { SearchInput } from '@/components/data/SearchInput'
import { Toolbar } from '@/components/data/Toolbar'
import { ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { useListParams } from '@/lib/useListParams'

import { useRoleAccess } from './access'
import { ROLE_FILTERS, type Role } from './api'
import { DeleteRoleDialog } from './DeleteRoleDialog'
import { useRoles } from './hooks'
import { RoleForm } from './RoleForm'
import { RoleTable } from './RoleTable'

export function RolesPage() {
  const { t } = useTranslation()
  const { canWrite } = useRoleAccess()
  const heading = useRef<HTMLHeadingElement>(null)
  // The open sheet: which role (none for a new one) and what opened it.
  const [editing, setEditing] = useState<{ role?: Role; opener: HTMLElement } | null>(null)
  const [deleting, setDeleting] = useState<{ role: Role; opener: HTMLElement } | null>(null)
  const params = useListParams(ROLE_FILTERS)
  const list = useRoles(params.sent)
  const roles = list.data?.pages.flatMap((page) => page.data)
  const filtered = Boolean(params.values.q)
  const clear = () => params.clear()

  const addButton = canWrite && (
    <Button onClick={(event) => setEditing({ opener: event.currentTarget })}>
      <PlusIcon aria-hidden />
      {t('roles.add')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader titleRef={heading} title={t('nav.roles')} description={t('roles.description')} actions={addButton} />

      <Toolbar label={t('list.filters')} filtered={filtered} onClear={clear}>
        <SearchInput label={t('roles.search')} value={params.values.q} onChange={(q) => params.update({ q })} />
      </Toolbar>

      {roles && roles.length > 0 && (
        <RoleTable
          roles={roles}
          stale={list.isPlaceholderData}
          onOpen={(role, opener) => setEditing({ role, opener })}
          onDelete={(role, opener) => setDeleting({ role, opener })}
        />
      )}
      {roles?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={filtered}
          onClear={clear}
          icon={ShieldIcon}
          title={t('roles.empty')}
          description={t('roles.emptyHint')}
          action={addButton}
        />
      )}
      <ListStatus list={list} shown={roles?.length} columns={4} />

      {editing && <RoleForm role={editing.role} returnFocus={editing.opener} onClose={() => setEditing(null)} />}
      {deleting && (
        <DeleteRoleDialog
          role={deleting.role}
          // A deleted role takes its row (and its menu button) with it: the heading stands in.
          returnFocus={() => (deleting.opener.isConnected ? deleting.opener : heading.current)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
