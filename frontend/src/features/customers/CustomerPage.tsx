import {
  ArrowRightIcon,
  CloudOffIcon,
  FolderOpenIcon,
  GlassesIcon,
  HistoryIcon,
  LayoutGridIcon,
  UserRoundXIcon,
  UsersRoundIcon,
} from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { CardSkeleton, RowsSkeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { Customer } from './api'
import { ArchiveDialog } from './ArchiveDialog'
import { AttachmentsPanel } from './AttachmentsPanel'
import { CustomerActivity } from './CustomerActivity'
import { CustomerForm } from './CustomerForm'
import { CustomerHeader, type HeaderAction } from './CustomerHeader'
import { CustomerOverview } from './CustomerOverview'
import { FamilyPanel } from './FamilyPanel'
import { useCustomer, useSetCustomerArchived } from './hooks'

const TABS = ['overview', 'family', 'prescriptions', 'attachments', 'activity'] as const
type Tab = (typeof TABS)[number]

function Back() {
  const { t } = useTranslation()
  return (
    <Button asChild variant="ghost" size="sm" className="self-start ps-2">
      <Link to={screens.customers.path}>
        <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
        {t('customers.page.back')}
      </Link>
    </Button>
  )
}

type Props = {
  /**
   * The Prescriptions tab, given by the routes (it is the prescriptions feature's timeline; features do not import
   * each other).
   */
  prescriptions: ComponentType<{ customer: Customer }>
}

/** A customer's page: who they are, their latest prescription, family, documents and history. Tab in the URL. */
export function CustomerPage({ prescriptions: Prescriptions }: Props) {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const { can } = useAuth()
  const branchId = useActiveBranch()
  const query = useCustomer(id)
  const archive = useSetCustomerArchived()
  const [editing, setEditing] = useState<HTMLElement | null>(null)
  const [archiving, setArchiving] = useState<HTMLElement | null>(null)
  const [params, setParams] = useSearchParams()
  // The history is the trail's, which takes `audit.view`.
  const canSeeActivity = can('audit.view')
  const asked = params.get('tab') as Tab | null
  const tab: Tab = asked && TABS.includes(asked) && (asked !== 'activity' || canSeeActivity) ? asked : 'overview'
  const customer = query.data

  if (!customer) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    return (
      <div className="flex flex-col gap-5">
        <Back />
        {query.isError ? (
          <EmptyState
            tone={missing ? 'neutral' : 'danger'}
            icon={missing ? UserRoundXIcon : CloudOffIcon}
            title={missing ? t('customers.page.notFound') : errorMessage(query.error)}
            description={missing ? t('customers.page.notFoundHint') : t('list.failedHint')}
            action={
              !missing && (
                <Button variant="outline" onClick={() => void query.refetch()}>
                  {t('common.retry')}
                </Button>
              )
            }
          />
        ) : (
          <>
            <RowsSkeleton rows={1} rowClass="h-28 rounded-2xl" />
            <CardSkeleton count={2} className="xl:grid-cols-2" />
          </>
        )}
      </div>
    )
  }

  const act = (action: HeaderAction, opener: HTMLElement) => {
    if (action === 'edit') setEditing(opener)
    else if (archive.isPending || branchId === null) return
    else if (action === 'archive') setArchiving(opener)
    else archive.mutate({ id: customer.id, name: customer.name, archived: false, branchId })
  }

  const tabs: { value: Tab; icon: typeof GlassesIcon }[] = [
    { value: 'overview', icon: LayoutGridIcon },
    { value: 'family', icon: UsersRoundIcon },
    { value: 'prescriptions', icon: GlassesIcon },
    { value: 'attachments', icon: FolderOpenIcon },
    ...(canSeeActivity ? [{ value: 'activity' as const, icon: HistoryIcon }] : []),
  ]

  return (
    <div className="flex flex-col gap-5">
      <Back />
      <CustomerHeader customer={customer} act={act} busy={archive.isPending} />
      {customer.archived_at && (
        <p className="rounded-xl border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          {t('customers.page.archivedNote')}
        </p>
      )}
      <Tabs
        value={tab}
        onValueChange={(next) => setParams(next === 'overview' ? {} : { tab: next }, { replace: true })}
        className="flex flex-col gap-5"
      >
        <TabsList>
          {tabs.map(({ value, icon: Icon }) => (
            <TabsTrigger key={value} value={value}>
              <Icon aria-hidden />
              {t(`customers.page.tabs.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <CustomerOverview customer={customer} />
        </TabsContent>
        <TabsContent value="family">
          <FamilyPanel customer={customer} />
        </TabsContent>
        <TabsContent value="prescriptions">
          <Prescriptions customer={customer} />
        </TabsContent>
        <TabsContent value="attachments">
          <AttachmentsPanel customer={customer} />
        </TabsContent>
        {canSeeActivity && (
          <TabsContent value="activity">
            <CustomerActivity customerId={customer.id} />
          </TabsContent>
        )}
      </Tabs>

      {editing && <CustomerForm customer={customer} returnFocus={editing} onClose={() => setEditing(null)} />}
      {archiving && (
        <ArchiveDialog
          name={customer.name}
          returnFocus={archiving}
          onClose={() => setArchiving(null)}
          onConfirm={() =>
            branchId !== null && archive.mutate({ id: customer.id, name: customer.name, archived: true, branchId })
          }
        />
      )}
    </div>
  )
}
