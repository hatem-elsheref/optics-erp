import type { UseInfiniteQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { Button } from '@/components/ui/button'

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

/** Under an infinite list: loading, the failure with a retry, and "load more". */
export function ListStatus({ list }: Props) {
  const { t } = useTranslation()

  return (
    <>
      {list.isPending && <output>{t('common.loading')}</output>}
      {list.isError && !list.isFetching && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert">{errorMessage(list.error)}</p>
          <Button
            variant="outline"
            onClick={() => void (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch())}
          >
            {t('common.retry')}
          </Button>
        </div>
      )}
      {list.hasNextPage && !list.isFetchNextPageError && (
        <Button
          variant="outline"
          className="self-center"
          aria-disabled={list.isFetching || undefined}
          onClick={() => void (list.isFetching || list.fetchNextPage())}
        >
          {t('common.loadMore')}
        </Button>
      )}
    </>
  )
}
