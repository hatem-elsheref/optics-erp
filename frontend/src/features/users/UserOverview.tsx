import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { label } from '@/lib/audit'
import { useAllRoles, roleLabel } from '@/lib/roles'
import { cairoDay } from '@/lib/time'

import { givesAllBranches } from './access'
import type { User } from './api'
import { LastSeen } from './LastSeen'

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col rounded-2xl border bg-card">
      <h2 className="border-b px-5 py-3.5 text-sm font-bold">{title}</h2>
      <div className="px-5 py-4">{children}</div>
    </section>
  )
}

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  )
}

/** The account at a glance: how they sign in, when, where they work, and what differs from their role. */
export function UserOverview({ user }: { user: User }) {
  const { t, i18n } = useTranslation()
  const role = useAllRoles().data?.find(({ id }) => id === user.role.id)
  const everywhere =
    user.branches.length === 0 &&
    role !== undefined &&
    givesAllBranches(role, user.permissions_grant, user.permissions_deny)
  const nameOf = (permission: string) => label(t, `permissions.${permission}`, permission)
  const none = <span className="font-normal text-muted-foreground">—</span>

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card title={t('users.account')}>
        <dl className="divide-y">
          <Item term={t('users.phone')}>{user.phone ? <span dir="ltr">{user.phone}</span> : none}</Item>
          <Item term={t('users.username')}>{user.username ? <span dir="ltr">{user.username}</span> : none}</Item>
          <Item term={t('users.role')}>{roleLabel(user.role, t)}</Item>
          <Item term={t('users.lastLogin')}>
            <LastSeen at={user.last_login_at} />
          </Item>
          <Item term={t('users.memberSince')}>
            {user.created_at ? cairoDay(i18n.language, user.created_at, true) : none}
          </Item>
        </dl>
      </Card>
      <div className="flex flex-col gap-4">
        <Card title={t('users.branches')}>
          {everywhere ? (
            <p className="text-sm">{t('users.allBranches')}</p>
          ) : user.branches.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('users.noBranches')}</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {user.branches.map((branch) => (
                <li
                  key={branch.id}
                  className="flex items-center gap-2 rounded-lg border bg-muted/40 px-2.5 py-1.5 text-sm"
                >
                  <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                    {branch.code}
                  </span>
                  {branch.name}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t('users.overrides')}>
          {user.permissions_grant.length + user.permissions_deny.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('users.noOverrides')}</p>
          ) : (
            <dl className="flex flex-col gap-3">
              {(['permissions_grant', 'permissions_deny'] as const).map(
                (list) =>
                  user[list].length > 0 && (
                    <div key={list} className="flex flex-col gap-2">
                      <dt className="text-xs font-medium text-muted-foreground">
                        {t(list === 'permissions_grant' ? 'users.grant' : 'users.deny')}
                      </dt>
                      <dd className="flex flex-wrap gap-1.5">
                        {user[list].map((permission) => (
                          <Badge key={permission} tone={list === 'permissions_grant' ? 'success' : 'danger'}>
                            {nameOf(permission)}
                          </Badge>
                        ))}
                      </dd>
                    </div>
                  ),
              )}
            </dl>
          )}
        </Card>
      </div>
    </div>
  )
}
