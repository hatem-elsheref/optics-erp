import { PlusIcon, ShieldIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ColumnsMenu } from '@/components/data/ColumnsMenu'
import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { DataToolbar } from '@/components/data/DataToolbar'
import { ListEmpty } from '@/components/data/ListEmpty'
import { SearchInput } from '@/components/data/SearchInput'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { ROLES_REVIEWED } from '@/lib/onboarding'
import { useStoredFlag } from '@/lib/storedFlag'
import { useListParams } from '@/lib/useListParams'

import { useRoleAccess } from './access'
import { ROLE_FILTERS, type Role } from './api'
import { DeleteRoleDialog } from './DeleteRoleDialog'
import { useRoles } from './hooks'
import { RoleForm } from './RoleForm'
import { useRoleColumns } from './RoleTable'

const rowId = (role: Role) => role.id

export function RolesPage() {
  const { t } = useTranslation()
  const { canWrite } = useRoleAccess()
  const heading = useRef<HTMLHeadingElement>(null)
  // The open sheet: which role (none for a new one) and what opened it.
  const [editing, setEditing] = useState<{ role?: Role; opener: HTMLElement } | null>(null)
  const [deleting, setDeleting] = useState<{ role: Role; opener: HTMLElement } | null>(null)
  const params = useListParams(ROLE_FILTERS)
  // Opening this screen ticks "review the roles" on Home's first steps.
  const [, setReviewed] = useStoredFlag(ROLES_REVIEWED)
  useEffect(() => setReviewed(true), [setReviewed])
  const list = useRoles(params.request)
  const roles = list.data?.data
  const filtered = params.isFiltered()
  const clear = () => params.clear()
  const columns = useColumns(
    'roles',
    useRoleColumns({
      onOpen: (role, opener) => setEditing({ role, opener }),
      onDelete: (role, opener) => setDeleting({ role, opener }),
    }),
    roles ?? [],
    rowId,
  )

  const addButton = canWrite && (
    <Button data-new-item aria-keyshortcuts="n" onClick={(event) => setEditing({ opener: event.currentTarget })}>
      <PlusIcon aria-hidden />
      {t('roles.add')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader titleRef={heading} title={t('nav.roles')} description={t('roles.description')} actions={addButton} />

      <DataToolbar
        label={t('list.filters')}
        filtered={filtered}
        onClear={clear}
        search={
          <SearchInput label={t('roles.search')} value={params.values.q} onChange={(q) => params.update({ q })} />
        }
        end={<ColumnsMenu columns={columns} />}
      />

      {roles && roles.length > 0 && (
        <DataTable
          columns={columns}
          label={t('nav.roles')}
          stale={list.isPlaceholderData}
          onRowEnter={(role, opener) => setEditing({ role, opener })}
          footer={<ListPager list={list} paging={params} />}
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
      <ListStatus list={list} paging={params} columns={4} pager={false} />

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
