import type { Dashboard } from '../../api'

/** Empty storefronts drawn at most; the last one says how many more the plan allows. */
export const MAX_SLOTS = 3

/**
 * How many more branches the plan allows: its limit less the active branches, from the shop-wide figures when the
 * viewer may see them, else from the branches in reach and the plan on `me`.
 */
export function openSlots(data: Dashboard, planMax: number): number {
  const max = data.branches?.max ?? planMax
  const active = data.branches?.active ?? (data.branches_today ?? []).filter((branch) => branch.is_active).length
  return Math.max(0, max - active)
}
