import {
  BuildingIcon,
  HistoryIcon,
  KeyRoundIcon,
  PackageCheckIcon,
  PackageMinusIcon,
  ShieldAlertIcon,
  ShieldIcon,
  UserPlusIcon,
  UserXIcon,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { canAny, useAuth } from '@/lib/session'
import { cairoToday } from '@/lib/time'

import type { Dashboard } from '../../api'
import { namesOf } from '../../shared/sentences'
import { useFacts } from '../../shared/useSayContext'

export type LauncherItem = {
  id: string
  label: string
  hint?: string
  icon: LucideIcon
  /** A count that needs the person (warning), shown beside "needs you" items. */
  badge?: number
  /** The single key that runs it when no field has the focus (by physical key). */
  key?: { code: string; label: string }
  run: () => void
}

/** What the launcher offers: what needs the person now, then the things they can start. Only what they may do. */
export function useLauncherItems(data: Dashboard): { needs: LauncherItem[]; actions: LauncherItem[] } {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { facts, context } = useFacts(data)
  const go = (to: string, state?: unknown) => () => void navigate(to, { state })

  const needs: LauncherItem[] = []
  if (facts.requests && can('users.manage')) {
    const { count, names } = facts.requests
    needs.push({
      id: 'requests',
      label: t('home.launcher.requests'),
      hint: names.length > 0 ? t('home.launcher.requestsHint', { names: namesOf(names, count, context) }) : undefined,
      icon: KeyRoundIcon,
      badge: count,
      run: go('/users?view=requests'),
    })
  }
  if (facts.failed24h && can('audit.view')) {
    needs.push({
      id: 'failed',
      label: t('home.launcher.failed'),
      hint: t('home.launcher.failedHint', { count: facts.failed24h }),
      icon: ShieldAlertIcon,
      badge: facts.failed24h,
      run: go('/audit?event=auth.login_failed'),
    })
  }
  if (facts.unassigned && can('users.manage')) {
    const { count, names, firstId } = facts.unassigned
    needs.push({
      id: 'unassigned',
      label:
        names.length > 0
          ? t('home.launcher.assign', { names: namesOf(names, count, context) })
          : t('home.launcher.assignMany', { count }),
      hint: t('home.launcher.assignHint'),
      icon: UserXIcon,
      run: go(count === 1 && firstId ? `/users/${firstId}` : '/users'),
    })
  }

  if (facts.transfersIn && can('stock.transfer')) {
    needs.push({
      id: 'transfersIn',
      label: t('home.launcher.transfersIncoming'),
      icon: PackageCheckIcon,
      badge: facts.transfersIn,
      run: go('/stock/transfers?direction=in&status=sent'),
    })
  }
  if (facts.lowStock && can('products.view')) {
    needs.push({
      id: 'lowStock',
      label: t('home.launcher.lowStock'),
      icon: PackageMinusIcon,
      badge: facts.lowStock,
      run: go('/stock?status=low'),
    })
  }

  const actions: LauncherItem[] = []
  if (can('users.manage')) {
    actions.push({
      id: 'addStaff',
      label: t('home.launcher.addStaff'),
      hint: data.staff ? t('home.launcher.inPlan', data.staff) : undefined,
      icon: UserPlusIcon,
      key: { code: 'KeyN', label: 'N' },
      run: go('/users', { add: true }),
    })
  }
  if (can('branches.manage')) {
    actions.push({
      id: 'addBranch',
      label: t('home.launcher.addBranch'),
      hint: data.branches ? t('home.launcher.inPlan', data.branches) : undefined,
      icon: BuildingIcon,
      key: { code: 'KeyB', label: 'B' },
      run: go('/branches'),
    })
  }
  if (canAny(can, ['roles.manage', 'users.manage'])) {
    actions.push({
      id: 'roles',
      label: t('home.launcher.roles'),
      hint: t('home.launcher.rolesHint'),
      icon: ShieldIcon,
      key: { code: 'KeyR', label: 'R' },
      run: go('/roles'),
    })
  }
  if (can('audit.view')) {
    const today = cairoToday()
    actions.push({
      id: 'today',
      label: t('home.launcher.todayLog'),
      hint: t('home.launcher.todayLogHint'),
      icon: HistoryIcon,
      key: { code: 'KeyL', label: 'L' },
      run: go(`/audit?from=${today}&to=${today}`),
    })
  }
  return { needs, actions }
}
