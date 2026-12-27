/** The branch list, read by the branches screen and by the staff screen's branch picker. Tenant-wide. */
import { useQuery } from '@tanstack/react-query'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import { allPages } from './allPages'
import { withQuery, type Paged } from './paging'

/** Backend `BranchResource`. */
export type Branch = {
  id: string
  code: string
  name: string
  phone: string | null
  address: string | null
  is_active: boolean
}

export type BranchPage = Paged<Branch>

export const listBranches = (page: number, signal: AbortSignal, perPage = 100) =>
  apiJson<BranchPage>(withQuery('/api/branches', { page, per_page: perPage }), { signal })

/** All of them with `branches.all`, else the person's own. */
export const useAllBranches = (enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.branches.list({ all: true }),
    queryFn: ({ signal }) => allPages((page) => listBranches(page, signal)),
    enabled,
  })
