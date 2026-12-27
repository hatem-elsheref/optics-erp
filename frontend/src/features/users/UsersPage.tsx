import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'

import type { User } from './api'
import { useUsers } from './hooks'
import { ResetPasswordDialog } from './ResetPasswordDialog'
import { UserForm } from './UserForm'
import { UserTable } from './UserTable'

/** Staff. The route asks for `users.manage`, which covers every action here. */
export function UsersPage() {
  const { t } = useTranslation()
  // The open dialog: which user (none for a new one) and what opened it.
  const [editing, setEditing] = useState<{ user?: User; opener: HTMLElement } | null>(null)
  const [resetting, setResetting] = useState<{ user: User; opener: HTMLElement } | null>(null)
  const list = useUsers()
  const users = list.data?.pages.flatMap((page) => page.data)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('nav.users')}</h1>
        <Button onClick={(event) => setEditing({ opener: event.currentTarget })}>
          <PlusIcon aria-hidden />
          {t('users.add')}
        </Button>
      </div>

      {users && users.length > 0 && (
        <UserTable
          users={users}
          onEdit={(user, opener) => setEditing({ user, opener })}
          onReset={(user, opener) => setResetting({ user, opener })}
        />
      )}
      {users?.length === 0 && <p className="text-muted-foreground">{t('users.empty')}</p>}
      <ListStatus list={list} />

      {editing && <UserForm user={editing.user} returnFocus={editing.opener} onClose={() => setEditing(null)} />}
      {resetting && (
        <ResetPasswordDialog user={resetting.user} returnFocus={resetting.opener} onClose={() => setResetting(null)} />
      )}
    </div>
  )
}
