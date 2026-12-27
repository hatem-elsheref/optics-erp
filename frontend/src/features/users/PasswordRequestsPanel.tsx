import { KeyRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useColumns } from '@/components/data/columns'
import { DataTable } from '@/components/data/DataTable'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { EmptyState } from '@/components/ui/empty-state'
import { useListParams } from '@/lib/useListParams'

import type { PasswordRequest } from './api'
import { usePasswordRequests } from './hooks'
import { useRequestColumns } from './PasswordRequestTable'
import { useRequestDialogs } from './useRequestDialogs'

const NO_FILTERS = [] as const
const rowId = (request: PasswordRequest) => request.id

/** Forgotten-password requests the viewer could answer, newest first, with their two actions. */
export function PasswordRequestsPanel() {
  const { t } = useTranslation()
  const params = useListParams(NO_FILTERS)
  const list = usePasswordRequests(params.request)
  const requests = list.data?.data
  const { setTemporary, askDismiss, dialogs } = useRequestDialogs()
  const columns = useColumns(
    'password-requests',
    useRequestColumns({ setTemporary: (request, opener) => setTemporary(request.user, opener), askDismiss }),
    requests ?? [],
    rowId,
  )

  return (
    <div className="flex flex-col gap-5">
      {requests && requests.length > 0 && (
        <DataTable
          columns={columns}
          label={t('users.requestsLabel')}
          stale={list.isPlaceholderData}
          onRowEnter={(request, opener) => setTemporary(request.user, opener)}
          cards
          footer={<ListPager list={list} paging={params} />}
        />
      )}
      {requests?.length === 0 && !list.isPlaceholderData && (
        <EmptyState icon={KeyRoundIcon} title={t('users.requestsEmpty')} description={t('users.requestsEmptyHint')} />
      )}
      <ListStatus list={list} paging={params} columns={5} pager={false} />
      {dialogs}
    </div>
  )
}
