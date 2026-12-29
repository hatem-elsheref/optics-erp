import { CrownIcon, PencilIcon, UserMinusIcon, UserPlusIcon, UsersRoundIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { RowActions } from '@/components/data/RowActions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { cn } from '@/lib/utils'

import { AddMemberDialog } from './AddMemberDialog'
import type { Customer, Family, FamilyMember } from './api'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Phone } from './CustomerPhone'
import { customerPath } from './format'
import { useMakeHolder, useRemoveFamilyMember } from './pageHooks'
import { RenameFamilyDialog } from './RenameFamilyDialog'

type Open =
  { kind: 'add' | 'rename'; opener: HTMLElement } | { kind: 'remove'; member: FamilyMember; opener: HTMLElement }

type RowProps = {
  member: FamilyMember
  family: Family
  self: boolean
  actions: { onHolder: () => void; onRemove: (opener: HTMLElement) => void; busy: boolean } | null
}

function MemberRow({ member, family, self, actions }: RowProps) {
  const { t } = useTranslation()
  const holder = member.id === family.holder_id
  const archived = member.archived_at !== null
  // A holder is an active member with a phone (`holder_archived`, `holder_needs_phone`).
  const canHold = !holder && !archived && member.mobile !== null
  return (
    <li className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3', archived && 'opacity-60')}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {self ? (
            <span className="truncate font-medium">
              <bdi>{member.name}</bdi>
            </span>
          ) : (
            <Link to={customerPath(member)} className="truncate font-medium transition-colors hover:text-primary">
              <bdi>{member.name}</bdi>
            </Link>
          )}
          {holder ? (
            <Badge tone="outline">
              <CrownIcon aria-hidden />
              {t('customers.page.holder')}
            </Badge>
          ) : (
            member.relationship &&
            member.relationship !== 'holder' && (
              <Badge tone="outline">{t(`customers.relationships.${member.relationship}`)}</Badge>
            )
          )}
          {self && <Badge tone="neutral">{t('customers.members.you')}</Badge>}
          {archived && <Badge tone="neutral">{t('customers.archived')}</Badge>}
        </div>
        <span dir="ltr" className="self-start font-mono text-xs text-muted-foreground">
          {member.code}
        </span>
      </div>
      <Phone number={member.mobile} verified={member.mobile_verified} />
      {actions && (
        <RowActions
          label={t('customers.members.actionsFor', { name: member.name })}
          actions={[
            ...(!canHold
              ? []
              : [
                  {
                    label: t('customers.members.makeHolder'),
                    icon: CrownIcon,
                    onSelect: actions.onHolder,
                    busy: actions.busy,
                  },
                ]),
            {
              label: t('customers.members.remove'),
              icon: UserMinusIcon,
              destructive: true,
              separated: canHold,
              busy: actions.busy,
              onSelect: actions.onRemove,
            },
          ]}
        />
      )}
    </li>
  )
}

/** The family: members with the holder marked, archived ones greyed; add, make holder, take out. */
export function FamilyPanel({ customer }: { customer: Customer }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const branchId = useActiveBranch()
  const [open, setOpen] = useState<Open | null>(null)
  const makeHolder = useMakeHolder()
  const remove = useRemoveFamilyMember()
  const family = customer.family
  const canManage = can('customers.manage')
  // An archived customer's family takes no one (`customer_archived`).
  const canAdd = canManage && customer.archived_at === null
  const busy = makeHolder.isPending || remove.isPending

  const addButton = canAdd && (
    <Button
      variant={family ? 'outline' : 'default'}
      onClick={(event) => setOpen({ kind: 'add', opener: event.currentTarget })}
    >
      <UserPlusIcon aria-hidden />
      {t('customers.members.add')}
    </Button>
  )

  return (
    <>
      {family ? (
        <section className="rounded-2xl border bg-card" aria-labelledby="family-title">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
            <h2 id="family-title" className="text-sm font-bold">
              {family.name ? <bdi>{family.name}</bdi> : t('customers.members.title')}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {canManage && (
                <Button variant="ghost" onClick={(event) => setOpen({ kind: 'rename', opener: event.currentTarget })}>
                  <PencilIcon aria-hidden />
                  {t('customers.members.rename')}
                </Button>
              )}
              {addButton}
            </div>
          </div>
          <ul className="divide-y">
            {family.members.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                family={family}
                self={member.id === customer.id}
                actions={
                  canManage
                    ? {
                        busy,
                        onHolder: () =>
                          !busy &&
                          branchId !== null &&
                          makeHolder.mutate({ familyId: family.id, holderId: member.id, branchId }),
                        onRemove: (opener) => !busy && setOpen({ kind: 'remove', member, opener }),
                      }
                    : null
                }
              />
            ))}
          </ul>
        </section>
      ) : (
        <EmptyState
          icon={UsersRoundIcon}
          title={t('customers.members.none')}
          description={t('customers.members.noneHint')}
          action={addButton}
        />
      )}

      {open?.kind === 'rename' && family && (
        <RenameFamilyDialog family={family} returnFocus={open.opener} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'add' && (
        <AddMemberDialog customer={customer} returnFocus={open.opener} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'remove' && family && (
        <ConfirmDialog
          title={t('customers.members.removeTitle', { name: open.member.name })}
          body={t('customers.members.removeBody')}
          action={t('customers.members.remove')}
          returnFocus={open.opener}
          onClose={() => setOpen(null)}
          onConfirm={() =>
            branchId !== null && remove.mutate({ familyId: family.id, memberId: open.member.id, branchId })
          }
        />
      )}
    </>
  )
}
