import { TriangleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/lib/session'

import { dayPart, firstName } from '../greeting'
import type { useDashboard } from '../hooks'
import { LayoutSwitch } from './LayoutSwitch'
import { ShopLine } from './ShopLine'

/** Whatever the layout, a failed load is the greeting, the way to switch, and a retry. */
export function HomeError({ dashboard }: { dashboard: ReturnType<typeof useDashboard> }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const busy = dashboard.isFetching
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t(`home.greeting.${dayPart()}`, { name: firstName(me.name) })}
        description={<ShopLine tenant={me.tenant} />}
        actions={<LayoutSwitch />}
      />
      <EmptyState
        tone="danger"
        icon={TriangleAlertIcon}
        title={t('home.error')}
        description={errorMessage(dashboard.error)}
        action={
          <Button
            variant="outline"
            loading={busy}
            aria-disabled={busy || undefined}
            onClick={() => !busy && void dashboard.refetch()}
          >
            {t('common.retry')}
          </Button>
        }
      />
    </div>
  )
}
