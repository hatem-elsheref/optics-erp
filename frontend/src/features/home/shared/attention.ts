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

/** Every attention code the screen knows, in the order Home lists them: what needs a person before the plan. */
export const ATTENTION_KINDS: Record<AttentionCode, AttentionKind> = {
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
  transfers_incoming: {
    icon: PackageCheckIcon,
    warning: false,
    fix: { to: '/stock/transfers?direction=in&status=sent', permission: 'stock.transfer' },
  },
  low_stock: { icon: PackageMinusIcon, warning: true, fix: { to: '/stock?status=low', permission: 'products.view' } },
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

/** The items Home can word, most pressing first. */
export const knownAttention = (items: Attention[]): KnownAttention[] =>
  items.filter(isKnown).sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code))

/** The item with this code, if the server sent it. */
export const attentionOf = (items: Attention[], code: AttentionCode) => items.find((item) => item.code === code)
