import { ArrowLeftIcon, BellIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Deferred } from '@/components/Deferred'
import { lazyNamed } from '@/lib/lazyNamed'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { Hint } from '@/components/ui/tooltip'
import { useAuth } from '@/lib/session'

import { screens } from './screens'

// The panel's content, fetched when the bell is first opened.
const Latest = lazyNamed(() => import('./AlertsLatest'), 'Latest')

/**
 * The bell: the shop's latest activity for whoever may read the trail, else a calm empty panel. No counts are
 * invented; there is no "unread" state until the backend keeps one.
 */
export function AlertsBell() {
  const { t } = useTranslation()
  const { can } = useAuth()
  const [open, setOpen] = useState(false)
  const allowed = can(screens.audit.permission)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint label={t('alerts.title')} side="bottom">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('alerts.title')}>
            <BellIcon aria-hidden strokeWidth={1.9} />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent className="w-[min(24rem,calc(100vw-1.5rem))] p-0">
        <div className="border-b px-4 py-3">
          <p className="text-sm font-bold">{t('alerts.title')}</p>
          <p className="text-xs text-muted-foreground">{t('alerts.sub')}</p>
        </div>
        <div className="max-h-[min(24rem,60dvh)] overflow-y-auto px-4 py-3">
          {allowed ? (
            <Deferred fallback={<RowsSkeleton rows={4} rowClass="h-10" />}>
              <Latest />
            </Deferred>
          ) : (
            <EmptyState bare icon={BellIcon} title={t('alerts.noAccess')} />
          )}
        </div>
        {allowed && (
          <div className="border-t p-2">
            <Button asChild variant="ghost" className="w-full justify-between">
              <Link to={screens.audit.path} onClick={() => setOpen(false)}>
                {t('alerts.viewAll')}
                <ArrowLeftIcon aria-hidden className="ltr:rotate-180" />
              </Link>
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
