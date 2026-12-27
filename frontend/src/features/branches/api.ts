/** Branches are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'

/** Backend `BranchResource`. */
export type Branch = {
  id: string
  code: string
  name: string
  phone: string | null
  address: string | null
  is_active: boolean
}

/** What create takes and update replaces. */
export type BranchInput = Pick<Branch, 'code' | 'name' | 'phone' | 'address'>

export type BranchPage = { data: Branch[]; meta: { next_cursor: string | null } }

export const listBranches = (cursor: string | null, signal: AbortSignal) =>
  apiJson<BranchPage>(cursor ? `/api/branches?${new URLSearchParams({ cursor })}` : '/api/branches', { signal })

/** Creates without an `id`, else replaces that branch. */
export const saveBranch = (input: BranchInput, id?: string) =>
  apiJson<{ data: Branch }>(id ? `/api/branches/${id}` : '/api/branches', {
    method: id ? 'PUT' : 'POST',
    body: input,
  })

export const setBranchActive = (id: string, active: boolean) =>
  apiJson<{ data: Branch }>(`/api/branches/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' })
