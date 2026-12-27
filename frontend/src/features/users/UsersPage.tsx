import { PlusIcon, UsersIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListEmpty } from '@/components/data/ListEmpty'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { useListParams } from '@/lib/useListParams'

import { USER_FILTERS, USER_SORT, type User } from './api'
import { useUsers } from './hooks'
import { useUserColumns } from './UserTable'
import { UserToolbar } from './UserToolbar'
import { useUserDialogs } from './useUserDialogs'
import { PasswordRequestsPanel } from './PasswordRequestsPanel'
import { UsersTabs } from './UsersTabs'

const rowId = (user: User) => user.id

/** Staff. The route asks for `users.manage`, which covers every action here. */
export function UsersPage() {
  const { t } = useTranslation()
  const params = useListParams(USER_FILTERS)
  const list = useUsers(params.request)
  const users = list.data?.data
  const { act, busy, dialogs, beyond } = useUserDialogs()
  const columns = useColumns('users', useUserColumns(act, busy), users ?? [], rowId)
  const addButton = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const filtered = params.isFiltered()
  const clear = () => params.clear(['sort'])

  // Sent here to add someone (the home screen's primary action): open the form once, as if the button was pressed.
  const asked = (location.state as { add?: boolean } | null)?.add === true
  useEffect(() => {
    if (!asked || !addButton.current) return
    act('add', undefined, addButton.current)
    void navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null })
  }, [asked, act, location.pathname, location.search, navigate])

  const add = (
    <Button
      ref={addButton}
      data-new-item
      aria-keyshortcuts="n"
      onClick={(event) => act('add', undefined, event.currentTarget)}
    >
      <PlusIcon aria-hidden />
      {t('users.add')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={t('nav.users')} description={t('users.description')} actions={add} />
      <UsersTabs
        staff={
          <>
            <UserToolbar params={params} filtered={filtered} onClear={clear} columns={columns} />

            {users && users.length > 0 && (
              <DataTable
                columns={columns}
                label={t('nav.users')}
                sort={params.values.sort}
                sortFallback={USER_SORT}
                onSort={(sort) => params.update({ sort })}
                stale={list.isPlaceholderData}
                onRowEnter={(user, opener) => !beyond(user) && act('edit', user, opener)}
                cards
                footer={<ListPager list={list} paging={params} />}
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
            <ListStatus list={list} paging={params} columns={7} pager={false} />
          </>
        }
        requests={<PasswordRequestsPanel />}
      />
      {dialogs}
    </div>
  )
}
