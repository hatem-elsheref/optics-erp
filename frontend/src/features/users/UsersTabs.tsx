import { KeyRoundIcon, UsersIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { usePasswordRequests } from './hooks'

type UsersView = 'staff' | 'requests'

/** `?view=requests` opens the requests (the home screen's attention item links there). */
function useUsersView(): [UsersView, (view: UsersView) => void] {
  const [params, setParams] = useSearchParams()
  const view: UsersView = params.get('view') === 'requests' ? 'requests' : 'staff'
  const set = (next: UsersView) => setParams(next === 'requests' ? { view: 'requests' } : {}, { replace: false })
  return [view, set]
}

const COUNT_QUERY = { page: '1', per_page: '10' }

/** Staff, and the password requests with how many wait (a warning badge while any do). */
export function UsersTabs({ staff, requests }: { staff: ReactNode; requests: ReactNode }) {
  const { t } = useTranslation()
  const [view, setView] = useUsersView()
  const waiting = usePasswordRequests(COUNT_QUERY).data?.meta.total ?? 0

  return (
    <Tabs value={view} onValueChange={(next) => setView(next as UsersView)} className="flex flex-col gap-5">
      <TabsList>
        <TabsTrigger value="staff">
          <UsersIcon aria-hidden />
          {t('users.staffTab')}
        </TabsTrigger>
        <TabsTrigger value="requests">
          <KeyRoundIcon aria-hidden />
          {t('users.requestsTab')}
          {waiting > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-warning/15 px-1.5 text-[11px] font-bold text-warning tabular-nums">
              {waiting}
            </span>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="staff" className="flex flex-col gap-5">
        {staff}
      </TabsContent>
      <TabsContent value="requests">{requests}</TabsContent>
    </Tabs>
  )
}
