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
  /** Not the server's: made here from `low_stock`, so every layout says it as it says the rest. */
  | 'low_stock'
  /** Not the server's either: the active branch's count from `transfers_incoming_by_branch`. */
  | 'transfers_incoming'

/** Something the shop should look at. A code added to the backend later still arrives; the screen skips it. */
export type Attention = { code: AttentionCode | (string & {}); params: Record<string, number> }

/** One of today's events, lighter than the trail's own rows: what a timeline needs. */
export type DayEvent = {
  id: string
  event: string
  occurred_at: string
  actor: { id: string | null; name: string | null } | null
  subject_label: string | null
  subject_type: string | null
  subject_id: string | null
  branch_id: string | null
}

/** Today in Cairo: the visible events, newest first, at most 300 (`truncated` when there were more). */
export type Today = { first_event_at: string | null; events: DayEvent[]; truncated: boolean }

export type StaffToday = {
  id: string
  name: string
  role: { id: string; slug: string; name: string }
  first_login_at: string | null
  last_login_at: string | null
  failed_logins_today: number
}

/** A branch in the viewer's reach: who works there and how their day went; `hours` only with audit.view. */
export type BranchToday = {
  id: string
  name: string
  code: string
  is_active: boolean
  staff: StaffToday[]
  hours: { hour: number; events: number; failed: number }[]
  attention: Attention[]
}

export type PersonRef = { id: string; name: string }

/**
 * `GET /api/dashboard`. A block the viewer may not see is left out: `staff`, `branches_today`, `password_requests`
 * (users.manage), `unassigned_users` (users.manage and branches.all), `branches` (branches.manage or branches.all),
 * `activity` and `today` (audit.view). `tenant` and `attention` are always there.
 * Contract: `.superpowers/home-layouts-contract.md`.
 */
export type Dashboard = {
  tenant: { name: string; status: 'trial' | 'active' | 'suspended'; trial_ends_at: string | null }
  staff?: Usage
  branches?: Usage
  activity?: { today: number; failed_logins_24h: number; latest: AuditEvent[] }
  attention: Attention[]
  /** How many variants run low in each branch the viewer may work in; only with `products.view`. */
  low_stock_by_branch?: Record<string, number>
  /** How many transfers are on their way to each branch the viewer may work in; only with `stock.transfer`. */
  transfers_incoming_by_branch?: Record<string, number>
  today?: Today
  branches_today?: BranchToday[]
  unassigned_users?: (PersonRef & { created_at: string | null })[]
  password_requests?: { count: number; items: { id: string; user: PersonRef; created_at: string | null }[] }
}

/** Asked without `X-Branch-Id`, so the view is the whole shop (a bounded admin is limited by the server). */
export const getDashboard = (signal: AbortSignal) =>
  apiJson<{ data: Dashboard }>('/api/dashboard', { signal }).then((body) => body.data)
