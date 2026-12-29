/** Branches are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'
import type { Branch, BranchPage } from '@/lib/branches'
import { withQuery } from '@/lib/paging'

export type { Branch }

/** What create takes and update replaces. */
export type BranchInput = Pick<Branch, 'code' | 'name' | 'phone' | 'address' | 'kind'>

/** `GET /api/branches` filters. Empty means not set; `sort` is `code` (default) `-code` `name` `-name`. */
export type BranchFilters = { q: string; status: string; sort: string }
export const BRANCH_FILTERS = ['q', 'status', 'sort'] as const satisfies readonly (keyof BranchFilters)[]
export const BRANCH_SORT = 'code'

/** A list request: the filters plus `page` and `per_page`. */
export type BranchQuery = Partial<BranchFilters> & { page?: string; per_page?: string }

export const listBranchPage = (query: BranchQuery, signal: AbortSignal) =>
  apiJson<BranchPage>(withQuery('/api/branches', query), { signal })

/** Creates without an `id`, else replaces that branch. */
export const saveBranch = (input: BranchInput, id?: string) =>
  apiJson<{ data: Branch }>(id ? `/api/branches/${id}` : '/api/branches', {
    method: id ? 'PUT' : 'POST',
    body: input,
  })

export const setBranchActive = (id: string, active: boolean) =>
  apiJson<{ data: Branch }>(`/api/branches/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' })
