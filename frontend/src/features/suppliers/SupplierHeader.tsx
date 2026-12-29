import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/CopyButton'
import { Avatar } from '@/components/layout/Avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/session'

import type { Supplier } from './api'

export type SupplierAction = 'edit' | 'archive' | 'restore' | 'opening' | 'pay'

type Props = { supplier: Supplier; act: (action: SupplierAction, opener: HTMLElement) => void; busy: boolean }

/** Who the supplier is (name, code, phone) and the record's own actions, by permission. */
export function SupplierHeader({ supplier, act, busy }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const archived = supplier.archived_at !== null
  const canManage = can('suppliers.manage')

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-4">
        <Avatar name={supplier.name} tone="neutral" className="size-14 text-xl" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="truncate text-2xl font-extrabold tracking-tight">
            <bdi>{supplier.name}</bdi>
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-0.5">
              <span dir="ltr" className="font-mono text-xs tabular-nums">
                {supplier.code}
              </span>
              <CopyButton value={supplier.code} label={t('suppliers.page.code')} />
            </span>
            {supplier.mobile && (
              <span className="inline-flex items-center gap-0.5">
                <span dir="ltr" className="tabular-nums">
                  {supplier.mobile}
                </span>
                <CopyButton value={supplier.mobile} label={t('suppliers.page.phone')} />
              </span>
            )}
            {archived && <Badge tone="neutral">{t('suppliers.archived')}</Badge>}
          </div>
        </div>
      </div>
      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={archived ? 'outline' : 'destructive-ghost'}
            aria-disabled={busy || undefined}
            onClick={(event) => act(archived ? 'restore' : 'archive', event.currentTarget)}
          >
            {archived ? <ArchiveRestoreIcon aria-hidden /> : <ArchiveIcon aria-hidden />}
            {t(archived ? 'suppliers.restore' : 'suppliers.archive')}
          </Button>
          <Button variant="outline" onClick={(event) => act('edit', event.currentTarget)}>
            <PencilIcon aria-hidden />
            {t('common.edit')}
          </Button>
        </div>
      )}
    </div>
  )
}
