import type { UseInfiniteQueryResult } from '@tanstack/react-query'
import { CloudOffIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { LoadMore } from '@/components/ui/pager'
import { TableSkeleton } from '@/components/ui/skeleton'

type Props = {
  list: Pick<
    UseInfiniteQueryResult,
    | 'isPending'
    | 'isError'
    | 'isFetching'
    | 'isFetchNextPageError'
    | 'isFetchingNextPage'
    | 'hasNextPage'
    | 'error'
    | 'refetch'
    | 'fetchNextPage'
  >
  /** Rows shown so far: with it, a bar says how many under the list. Lists are cursor-paged, so no total. */
  shown?: number
  /** The skeleton's columns, to match the table it stands in for. */
  columns?: number
}

/** Under an infinite list: loading (a table-shaped skeleton), the failure with a retry, and "load more". */
export function ListStatus({ list, shown, columns }: Props) {
  const { t } = useTranslation()
  const failedFirst = list.isError && !list.isFetching && !list.isFetchNextPageError
  const canMore = list.hasNextPage && !list.isFetchNextPageError
  // Busy only while the next page is read, not while a filter change reads the first again.
  const busy = list.isFetchingNextPage || (list.isFetching && !list.isPending)

  return (
    <>
      {list.isPending && !list.isError && <TableSkeleton columns={columns} />}
      {failedFirst && (
        <EmptyState
          tone="danger"
          icon={CloudOffIcon}
          title={errorMessage(list.error)}
          description={t('list.failedHint')}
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
      {shown !== undefined && shown > 0 ? (
        <LoadMore
          shown={shown}
          hasMore={!!canMore}
          busy={busy}
          onMore={() => void list.fetchNextPage()}
          className="px-1"
        />
      ) : (
        canMore && (
          <Button
            variant="outline"
            className="self-center"
            loading={busy}
            aria-disabled={busy || undefined}
            onClick={() => void (busy || list.fetchNextPage())}
          >
            {t('common.loadMore')}
          </Button>
        )
      )}
    </>
  )
}
