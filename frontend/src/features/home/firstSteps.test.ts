import { describe, expect, it } from 'vitest'

import { DEFAULT_APPEARANCE } from '@/lib/appearance'

import type { Dashboard } from './api'
import { onboardingSteps } from './firstSteps'

const data = (over: Partial<Dashboard> = {}): Dashboard => ({
  tenant: { name: 'محل', status: 'active', trial_ends_at: null },
  staff: { active: 1, max: 10 },
  branches: { active: 1, max: 3 },
  attention: [],
  ...over,
})
const all = () => true
const state = (over: Partial<Parameters<typeof onboardingSteps>[0]> = {}) =>
  onboardingSteps({ data: data(), can: all, appearance: DEFAULT_APPEARANCE, rolesReviewed: false, ...over })
const ids = (steps: ReturnType<typeof onboardingSteps>) => steps.map((step) => `${step.id}:${step.done}`)

describe('first steps', () => {
  it('starts with nothing done for a new shop', () => {
    expect(ids(state())).toEqual(['branch:false', 'staff:false', 'roles:false', 'appearance:false'])
  })

  it('ticks each step from what the shop really has', () => {
    expect(
      ids(
        state({
          data: data({ staff: { active: 3, max: 10 }, branches: { active: 2, max: 3 } }),
          rolesReviewed: true,
          appearance: { ...DEFAULT_APPEARANCE, mode: 'light' },
        }),
      ),
    ).toEqual(['branch:true', 'staff:true', 'roles:true', 'appearance:true'])
  })

  it('leaves out a second branch when the plan allows one only, and steps this person may not do', () => {
    expect(ids(state({ data: data({ branches: { active: 1, max: 1 } }) }))).not.toContain('branch:false')
    expect(ids(state({ can: () => false }))).toEqual(['appearance:false'])
  })
})
