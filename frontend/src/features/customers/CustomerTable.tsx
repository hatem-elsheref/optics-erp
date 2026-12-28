import { ArchiveIcon, ArchiveRestoreIcon, ExternalLinkIcon, UsersRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { Column } from '@/components/data/columns'
import { RowActions, type RowAction } from '@/components/data/RowActions'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/session'

import type { CustomerRow } from './api'
import { Phone } from './CustomerPhone'
import { customerPath, isOverdue, shortDate } from './format'

type Handlers = {
  /** Archive (confirmed first) or restore; `opener` gets the focus back. */
  onArchive: (customer: CustomerRow, opener: HTMLElement) => void
  busy: boolean
}

/** The customer table: name and code (opens the file), phone, family, exams, where registered, the ⋮ menu. */
export function useCustomerColumns({ onArchive, busy }: Handlers): Column<CustomerRow>[] {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  const canManage = can('customers.manage')
  const day = (date: string | null) => (date ? shortDate(date, i18n.language) : '—')

  const actions = (customer: CustomerRow): RowAction[] => {
    const list: RowAction[] = [{ label: t('customers.open'), icon: ExternalLinkIcon, to: customerPath(customer) }]
    if (canManage) {
      const archived = customer.archived_at !== null
      list.push({
        label: t(archived ? 'customers.restore' : 'customers.archive'),
        icon: archived ? ArchiveRestoreIcon : ArchiveIcon,
        destructive: !archived,
        busy,
        separated: true,
        onSelect: (opener) => onArchive(customer, opener),
      })
    }
    return list
  }

  return [
    {
      id: 'name',
      header: t('customers.name'),
      sort: 'name',
      card: 'title',
      cell: (customer) => (
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 leading-tight">
            <Link
              to={customerPath(customer)}
              className="block truncate font-medium underline-offset-4 hover:text-primary hover:underline"
            >
              {customer.name}
            </Link>
            <span dir="ltr" className="block text-xs text-muted-foreground tabular-nums">
              {customer.code}
            </span>
          </div>
          {customer.archived_at && <Badge tone="neutral">{t('customers.archived')}</Badge>}
        </div>
      ),
    },
    {
      id: 'mobile',
      header: t('customers.mobile'),
      hideable: true,
      cell: (customer) => <Phone number={customer.mobile} verified={customer.mobile_verified} />,
    },
    {
      id: 'family',
      header: t('customers.family'),
      hideBelow: 'md',
      hideable: true,
      cell: (customer) =>
        customer.family ? (
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <UsersRoundIcon aria-hidden className="size-4" />
            <span className="tabular-nums">{customer.family.size}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: 'last_exam',
      header: t('customers.lastExam'),
      sort: 'last_exam',
      hideBelow: 'sm',
      hideable: true,
      className: 'text-sm text-muted-foreground tabular-nums',
      cell: (customer) => day(customer.last_exam_on),
    },
    {
      id: 'next_exam',
      header: t('customers.nextExam'),
      hideable: true,
      className: 'text-sm tabular-nums',
      cell: (customer) =>
        isOverdue(customer.next_exam_due_on) ? (
          <span data-tone="overdue" className="inline-flex items-center gap-2 text-warning">
            {day(customer.next_exam_due_on)}
            <Badge tone="warning" className="h-5 px-2 text-[11px]">
              {t('customers.overdue')}
            </Badge>
          </span>
        ) : (
          <span className="text-muted-foreground">{day(customer.next_exam_due_on)}</span>
        ),
    },
    {
      id: 'created_branch',
      header: t('customers.createdBranch'),
      hideBelow: 'lg',
      hideable: true,
      className: 'text-sm text-muted-foreground',
      cell: (customer) => customer.created_branch.name,
    },
    {
      id: 'actions',
      header: t('customers.actions'),
      srHeader: true,
      card: 'end',
      className: 'w-12 px-2 text-end',
      cell: (customer) => (
        <RowActions label={t('list.rowActions', { name: customer.name })} actions={actions(customer)} />
      ),
    },
  ]
}
