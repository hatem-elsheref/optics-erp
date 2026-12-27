/** The branch list, read by the branches screen and by the staff screen's branch picker. Tenant-wide. */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { allPages, pageQuery } from './allPages'

/** Backend `BranchResource`. */
export type Branch = {
  id: string
  code: string
  name: string
  phone: string | null
  address: string | null
  is_active: boolean
}

export type BranchPage = { data: Branch[]; meta: { next_cursor: string | null } }

export const listBranches = (cursor: string | null, signal: AbortSignal, perPage?: number) =>
  apiJson<BranchPage>(`/api/branches${pageQuery(cursor, perPage)}`, { signal })

/** All of them with `branches.all`, else the person's own. */
export const useAllBranches = (enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.branches.list({ all: true }),
    queryFn: ({ signal }) => allPages((cursor) => listBranches(cursor, signal, 100)),
    enabled,
  })
