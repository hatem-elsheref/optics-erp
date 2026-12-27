import { ArrowRightIcon, CloudOffIcon, HistoryIcon, LayoutGridIcon, UserRoundXIcon } from 'lucide-react'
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

import { useUser } from './hooks'
import { UserActivity } from './UserActivity'
import { PendingRequestBanner } from './PendingRequestBanner'
import { UserHeader } from './UserHeader'
import { UserOverview } from './UserOverview'
import { useUserDialogs } from './useUserDialogs'

function Back() {
  const { t } = useTranslation()
  return (
    <Button asChild variant="ghost" size="sm" className="self-start ps-2">
      <Link to={screens.users.path}>
        <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
        {t('users.back')}
      </Link>
    </Button>
  )
}

/** One staff member: who they are, how they sign in, where they work, and what was done to the account. */
export function UserDetailPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const { can } = useAuth()
  const query = useUser(id)
  const { act, busy, dialogs } = useUserDialogs()
  const [params, setParams] = useSearchParams()
  // The history is the trail's, which takes `audit.view`.
  const canSeeActivity = can('audit.view')
  const tab = canSeeActivity && params.get('tab') === 'activity' ? 'activity' : 'overview'
  const user = query.data

  if (!user) {
    const missing = query.error instanceof ApiError && query.error.status === 404
    return (
      <div className="flex flex-col gap-5">
        <Back />
        {query.isError ? (
          <EmptyState
            tone={missing ? 'neutral' : 'danger'}
            icon={missing ? UserRoundXIcon : CloudOffIcon}
            title={missing ? t('users.notFound') : errorMessage(query.error)}
            description={missing ? t('users.notFoundHint') : t('list.failedHint')}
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

  return (
    <div className="flex flex-col gap-5">
      <Back />
      <UserHeader user={user} act={act} busy={busy} />
      <PendingRequestBanner user={user} />
      <Tabs
        value={tab}
        onValueChange={(next) => setParams(next === 'overview' ? {} : { tab: next }, { replace: true })}
        className="flex flex-col gap-5"
      >
        <TabsList>
          <TabsTrigger value="overview">
            <LayoutGridIcon aria-hidden />
            {t('users.overview')}
          </TabsTrigger>
          {canSeeActivity && (
            <TabsTrigger value="activity">
              <HistoryIcon aria-hidden />
              {t('users.activity')}
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="overview">
          <UserOverview user={user} />
        </TabsContent>
        {canSeeActivity && (
          <TabsContent value="activity">
            <UserActivity userId={user.id} />
          </TabsContent>
        )}
      </Tabs>
      {dialogs}
    </div>
  )
}
