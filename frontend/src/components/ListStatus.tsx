import type { UseQueryResult } from '@tanstack/react-query'
import { CloudOffIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { Pager } from '@/components/data/Pager'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { TableSkeleton } from '@/components/ui/skeleton'
import type { Paged } from '@/lib/paging'

type Props = {
  list: Pick<
    UseQueryResult<Paged<unknown>>,
    'data' | 'isPending' | 'isError' | 'isFetching' | 'isPlaceholderData' | 'error' | 'refetch'
  >
  /** From `useListParams`: the page links and the rows-per-page choice. */
  paging?: {
    perPage: number
    setPage: (page: number, options?: { replace?: boolean }) => void
    setPerPage: (size: number) => void
  }
  /** The skeleton's columns, to match the table it stands in for. */
  columns?: number
  /** A short feed: no rows-per-page choice. */
  fixedSize?: boolean
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * Around a paged list: loading (a table-shaped skeleton), a failure with a retry, and the pager under the rows. A
 * page past the end (rows deleted meanwhile) moves to the last one.
 */
export function ListStatus({ list, paging, columns, fixedSize }: Props) {
  const { t } = useTranslation()
  const meta = list.data?.meta
  const past = meta !== undefined && meta.total > 0 && meta.current_page > meta.last_page
  const setPage = paging?.setPage

  useEffect(() => {
    if (past && setPage) setPage(meta.last_page, { replace: true })
  }, [past, setPage, meta?.last_page])

  const onPage = (page: number) => {
    setPage?.(page)
    window.scrollTo?.({ top: 0, behavior: reduced() ? 'auto' : 'smooth' })
  }

  return (
    <>
      {list.isPending && !list.isError && <TableSkeleton columns={columns} />}
      {list.isError && !list.isFetching && !list.data && (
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
      {list.isError && !list.isFetching && list.data && (
        <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
          <p role="alert" className="font-medium text-destructive">
            {errorMessage(list.error)}
          </p>
          <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {meta && paging && meta.total > 0 && (
        <Pager
          meta={meta}
          onPage={onPage}
          perPage={paging.perPage}
          onPerPage={paging.setPerPage}
          busy={list.isFetching && list.isPlaceholderData}
          fixedSize={fixedSize}
          className="px-1"
        />
      )}
    </>
  )
}
