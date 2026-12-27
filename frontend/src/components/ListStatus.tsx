import type { UseInfiniteQueryResult } from '@tanstack/react-query'
import { CloudOffIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { TableSkeleton } from '@/components/ui/skeleton'

type Props = {
  list: Pick<
    UseInfiniteQueryResult,
    | 'isPending'
    | 'isError'
    | 'isFetching'
    | 'isFetchNextPageError'
    | 'hasNextPage'
    | 'error'
    | 'refetch'
    | 'fetchNextPage'
  >
}

/** Under an infinite list: loading (a table-shaped skeleton), the failure with a retry, and "load more". */
export function ListStatus({ list }: Props) {
  const { t } = useTranslation()
  const failedFirst = list.isError && !list.isFetching && !list.isFetchNextPageError

  return (
    <>
      {list.isPending && !list.isError && <TableSkeleton />}
      {failedFirst && (
        <EmptyState
          tone="danger"
          icon={CloudOffIcon}
          title={errorMessage(list.error)}
          action={
            <Button variant="outline" onClick={() => void list.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      )}
      {list.isError && !list.isFetching && list.isFetchNextPageError && (
        <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
          <p role="alert" className="font-semibold text-destructive">
            {errorMessage(list.error)}
          </p>
          <Button variant="outline" size="sm" onClick={() => void list.fetchNextPage()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {list.hasNextPage && !list.isFetchNextPageError && (
        <Button
          variant="outline"
          className="self-center"
          loading={list.isFetching}
          aria-disabled={list.isFetching || undefined}
          onClick={() => void (list.isFetching || list.fetchNextPage())}
        >
          {t('common.loadMore')}
        </Button>
      )}
    </>
  )
}
