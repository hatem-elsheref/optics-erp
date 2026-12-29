import {
  BuildingIcon,
  HourglassIcon,
  KeyRoundIcon,
  PackageCheckIcon,
  PackageMinusIcon,
  ShieldAlertIcon,
  UsersIcon,
  UserXIcon,
  type LucideIcon,
} from 'lucide-react'

import type { Attention, AttentionCode } from '../api'

export type AttentionKind = {
  icon: LucideIcon
  warning: boolean
  /** Where the fix is, and what opening it needs. None for the trial: only the platform can extend it. */
  fix?: { to: string; permission: string }
}

/**
 * Every attention code the screen knows, in the order every Home layout lists them: the day's work first (low stock,
 * goods on their way in), then the admin and security items (failed sign-ins, password requests), then the plan.
 */
export const ATTENTION_KINDS: Record<AttentionCode, AttentionKind> = {
  low_stock: { icon: PackageMinusIcon, warning: true, fix: { to: '/stock?status=low', permission: 'products.view' } },
  transfers_incoming: {
    icon: PackageCheckIcon,
    warning: false,
    fix: { to: '/stock/transfers?direction=in&status=sent', permission: 'stock.transfer' },
  },
  failed_logins: {
    icon: ShieldAlertIcon,
    warning: true,
    fix: { to: '/audit?event=auth.login_failed', permission: 'audit.view' },
  },
  password_reset_requests: {
    icon: KeyRoundIcon,
    warning: true,
    fix: { to: '/users?view=requests', permission: 'users.manage' },
  },
  users_without_branch: { icon: UserXIcon, warning: false, fix: { to: '/users', permission: 'users.manage' } },
  trial_ending: { icon: HourglassIcon, warning: true },
  limit_users_near: { icon: UsersIcon, warning: true, fix: { to: '/users', permission: 'users.manage' } },
  limit_branches_reached: {
    icon: BuildingIcon,
    warning: true,
    fix: { to: '/branches', permission: 'branches.manage' },
  },
}

const ORDER = Object.keys(ATTENTION_KINDS) as AttentionCode[]

export type KnownAttention = Attention & { code: AttentionCode }

/** A code added to the backend later still arrives; Home skips what it cannot word. */
export const isKnown = (item: Attention): item is KnownAttention => item.code in ATTENTION_KINDS

/** Where a code stands in Home's order (lower first). */
export const attentionRank = (code: AttentionCode): number => ORDER.indexOf(code)

/** The items Home can word, in Home's order. */
export const knownAttention = (items: Attention[]): KnownAttention[] =>
  items.filter(isKnown).sort((a, b) => attentionRank(a.code) - attentionRank(b.code))

/** The item with this code, if the server sent it. */
export const attentionOf = (items: Attention[], code: AttentionCode) => items.find((item) => item.code === code)
