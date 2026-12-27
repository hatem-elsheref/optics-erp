import { PlusIcon, UsersIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { ListEmpty } from '@/components/data/ListEmpty'
import { ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { useListParams } from '@/lib/useListParams'

import { USER_FILTERS } from './api'
import { useUsers } from './hooks'
import { UserTable } from './UserTable'
import { UserToolbar } from './UserToolbar'
import { useUserDialogs } from './useUserDialogs'

/** Staff. The route asks for `users.manage`, which covers every action here. */
export function UsersPage() {
  const { t } = useTranslation()
  const params = useListParams(USER_FILTERS)
  const list = useUsers(params.sent)
  const users = list.data?.pages.flatMap((page) => page.data)
  const { act, busy, dialogs } = useUserDialogs()
  const addButton = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const filtered = Boolean(params.values.q || params.values.role_id || params.values.branch_id || params.values.status)
  const clear = () => params.clear(['sort'])

  // Sent here to add someone (the home screen's primary action): open the form once, as if the button was pressed.
  const asked = (location.state as { add?: boolean } | null)?.add === true
  useEffect(() => {
    if (!asked || !addButton.current) return
    act('add', undefined, addButton.current)
    void navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null })
  }, [asked, act, location.pathname, location.search, navigate])

  const add = (
    <Button ref={addButton} onClick={(event) => act('add', undefined, event.currentTarget)}>
      <PlusIcon aria-hidden />
      {t('users.add')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('nav.users')} description={t('users.description')} actions={add} />
      <UserToolbar
        values={params.values}
        sent={params.sent}
        update={params.update}
        filtered={filtered}
        onClear={clear}
      />

      {users && users.length > 0 && (
        <UserTable
          users={users}
          sort={params.values.sort}
          onSort={(sort) => params.update({ sort })}
          stale={list.isPlaceholderData}
          act={act}
          busy={busy}
        />
      )}
      {users?.length === 0 && !list.isPlaceholderData && (
        <ListEmpty
          filtered={filtered}
          onClear={clear}
          icon={UsersIcon}
          title={t('users.empty')}
          description={t('users.emptyHint')}
          action={
            <Button onClick={(event) => act('add', undefined, event.currentTarget)}>
              <PlusIcon aria-hidden />
              {t('users.add')}
            </Button>
          }
        />
      )}
      <ListStatus list={list} shown={users?.length} columns={7} />
      {dialogs}
    </div>
  )
}
