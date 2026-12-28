import type { Appearance } from '@/lib/appearance'
import { DEFAULT_APPEARANCE } from '@/lib/appearance'

import type { Dashboard } from './api'

export type StepId = 'branch' | 'staff' | 'roles' | 'appearance'
export type Step = { id: StepId; done: boolean; to: string }

type State = {
  data: Dashboard
  can: (permission: string) => boolean
  appearance: Appearance
  rolesReviewed: boolean
}

/**
 * The first steps, from what the shop really has. A step shows only where it applies: a second branch only while
 * there is one and the plan allows more; staff, roles and branches only for someone who may manage them.
 */
export function onboardingSteps({ data, can, appearance, rolesReviewed }: State): Step[] {
  const steps: Step[] = []
  const branches = data.branches
  if (branches && can('branches.manage') && (branches.active >= 2 || branches.max >= 2)) {
    steps.push({ id: 'branch', done: branches.active >= 2, to: '/branches' })
  }
  if (data.staff && can('users.manage')) {
    steps.push({ id: 'staff', done: data.staff.active >= 2, to: '/users' })
  }
  if (can('roles.manage')) steps.push({ id: 'roles', done: rolesReviewed, to: '/roles' })
  // The look of the interface; Home's layout is a choice of its own, not part of this step.
  const changed = (Object.keys(DEFAULT_APPEARANCE) as (keyof Appearance)[]).some(
    (key) => key !== 'homeLayout' && appearance[key] !== DEFAULT_APPEARANCE[key],
  )
  steps.push({ id: 'appearance', done: changed, to: '/settings/appearance' })
  return steps
}
