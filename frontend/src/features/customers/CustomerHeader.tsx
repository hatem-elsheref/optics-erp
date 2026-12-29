import { ArchiveIcon, ArchiveRestoreIcon, CrownIcon, MessageCircleIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { CopyButton } from '@/components/CopyButton'
import { Avatar } from '@/components/layout/Avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'
import { useActiveBranchKind } from '@/lib/useActiveBranchKind'

import type { Customer } from './api'
import { Phone } from './CustomerPhone'
import { newPrescriptionPath, whatsappLink } from './format'

export type HeaderAction = 'edit' | 'archive' | 'restore'

type Props = { customer: Customer; act: (action: HeaderAction, opener: HTMLElement) => void; busy: boolean }

/** Who this is (name, code, age, phone, place in the family) and what may be done, by permission. */
export function CustomerHeader({ customer, act, busy }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const kind = useActiveBranchKind()
  const archived = customer.archived_at !== null
  const canManage = can('customers.manage')
  const whatsapp = whatsappLink(customer)

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-4">
        <Avatar name={customer.name} tone="neutral" className="size-14 text-xl" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="truncate text-2xl font-extrabold tracking-tight">
            <bdi>{customer.name}</bdi>
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-0.5">
              <span dir="ltr" className="font-mono text-xs tabular-nums">
                {customer.code}
              </span>
              <CopyButton value={customer.code} label={t('customers.page.code')} />
            </span>
            {customer.age !== null && (
              <span>
                {t(customer.birth_date_estimated ? 'customers.page.yearsEstimated' : 'customers.page.years', {
                  count: customer.age,
                })}
              </span>
            )}
            {customer.mobile && (
              <span className="inline-flex items-center gap-0.5">
                <Phone number={customer.mobile} verified={customer.mobile_verified} />
                <CopyButton value={customer.mobile} label={t('customers.page.phone')} />
              </span>
            )}
            {customer.relationship === 'holder' ? (
              <Badge tone="outline">
                <CrownIcon aria-hidden />
                {t('customers.page.holder')}
              </Badge>
            ) : (
              customer.relationship && (
                <Badge tone="outline">{t(`customers.relationships.${customer.relationship}`)}</Badge>
              )
            )}
            {archived && <Badge tone="neutral">{t('customers.archived')}</Badge>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {whatsapp && (
          <Button asChild variant="outline">
            <a
              href={whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('customers.page.whatsappTo', { name: customer.name })}
            >
              <MessageCircleIcon aria-hidden />
              {t('customers.page.whatsapp')}
            </a>
          </Button>
        )}
        {canManage && (
          <Button
            variant={archived ? 'outline' : 'destructive-ghost'}
            aria-disabled={busy || undefined}
            onClick={(event) => act(archived ? 'restore' : 'archive', event.currentTarget)}
          >
            {archived ? <ArchiveRestoreIcon aria-hidden /> : <ArchiveIcon aria-hidden />}
            {t(archived ? 'customers.restore' : 'customers.archive')}
          </Button>
        )}
        {canManage && (
          <Button variant="outline" onClick={(event) => act('edit', event.currentTarget)}>
            <PencilIcon aria-hidden />
            {t('common.edit')}
          </Button>
        )}
        {/* None for an archived customer (`customer_archived`), nor in a warehouse (`branch_not_shop`). */}
        {can('prescriptions.create') && !archived && kind === 'shop' && (
          <Button asChild>
            <Link to={newPrescriptionPath(customer)}>
              <PlusIcon aria-hidden />
              {t('customers.page.newPrescription')}
            </Link>
          </Button>
        )}
      </div>
    </div>
  )
}
