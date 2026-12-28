import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Avatar } from '@/components/layout/Avatar'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/session'
import { roleLabel } from '@/lib/roles'

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="text-end text-sm font-medium">{children}</dd>
    </div>
  )
}

/** Who is signed in: as the shop sees them. Changing these is an admin's job, on the staff screen. */
export function AccountCard() {
  const { t } = useTranslation()
  const { me } = useAuth()
  const none = <span className="font-normal text-muted-foreground">—</span>

  return (
    <section aria-label={t('profile.account')} className="rounded-2xl border bg-card">
      <div className="flex flex-col items-center gap-3 border-b px-5 pt-6 pb-5 text-center">
        <Avatar name={me.name} className="size-16 text-2xl" />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{me.name}</p>
          <div className="mt-1 flex flex-wrap justify-center gap-1.5">
            <Badge tone="outline">{roleLabel(me.role, t)}</Badge>
          </div>
        </div>
      </div>
      <dl className="divide-y px-5 py-2">
        <Item term={t('profile.shop')}>
          <bdi>{me.tenant.name}</bdi>
        </Item>
        <Item term={t('users.phone')}>{me.phone ? <span dir="ltr">{me.phone}</span> : none}</Item>
        <Item term={t('users.username')}>{me.username ? <span dir="ltr">{me.username}</span> : none}</Item>
        <Item term={t('users.branches')}>
          {me.branches.length > 0 ? (
            <span className="flex flex-wrap justify-end gap-1">
              {me.branches.map((branch) => (
                <span key={branch.id} className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
                  {branch.name}
                </span>
              ))}
            </span>
          ) : (
            none
          )}
        </Item>
      </dl>
      <p className="border-t px-5 py-3 text-xs text-muted-foreground">{t('profile.accountHint')}</p>
    </section>
  )
}
