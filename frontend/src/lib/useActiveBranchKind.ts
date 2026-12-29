import type { BranchKind } from './branches'
import { useAuth } from './session'

/** The active branch's kind: hide what a warehouse refuses (`branch_not_shop`). No branch counts as a shop. */
export const useActiveBranchKind = (): BranchKind => useAuth().activeBranch?.kind ?? 'shop'
