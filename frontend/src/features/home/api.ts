import { apiJson } from '@/api/http'
import type { AuditEvent } from '@/lib/audit'

/** A used-of-allowed pair: active staff or branches against the plan's limit. */
export type Usage = { active: number; max: number }

export type AttentionCode =
  | 'trial_ending'
  | 'failed_logins'
  | 'users_without_branch'
  | 'limit_users_near'
  | 'limit_branches_reached'
  | 'password_reset_requests'

/** Something the shop should look at. A code added to the backend later still arrives; the screen skips it. */
export type Attention = { code: AttentionCode | (string & {}); params: Record<string, number> }

/**
 * `GET /api/dashboard`. A block the viewer may not see is left out: `staff` (users.manage), `branches`
 * (branches.manage or branches.all), `activity` (audit.view). `tenant` and `attention` are always there.
 */
export type Dashboard = {
  tenant: { name: string; status: 'trial' | 'active' | 'suspended'; trial_ends_at: string | null }
  staff?: Usage
  branches?: Usage
  activity?: { today: number; failed_logins_24h: number; latest: AuditEvent[] }
  attention: Attention[]
}

/** Asked without `X-Branch-Id`, so the view is the whole shop (a bounded admin is limited by the server). */
export const getDashboard = (signal: AbortSignal) =>
  apiJson<{ data: Dashboard }>('/api/dashboard', { signal }).then((body) => body.data)
