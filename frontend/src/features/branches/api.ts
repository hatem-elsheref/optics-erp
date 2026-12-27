/** Branches are tenant-wide: no request here takes a `branchId`. */
import { apiJson } from '@/api/http'
import type { Branch } from '@/lib/branches'

export type { Branch }

/** What create takes and update replaces. */
export type BranchInput = Pick<Branch, 'code' | 'name' | 'phone' | 'address'>

/** Creates without an `id`, else replaces that branch. */
export const saveBranch = (input: BranchInput, id?: string) =>
  apiJson<{ data: Branch }>(id ? `/api/branches/${id}` : '/api/branches', {
    method: id ? 'PUT' : 'POST',
    body: input,
  })

export const setBranchActive = (id: string, active: boolean) =>
  apiJson<{ data: Branch }>(`/api/branches/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' })
