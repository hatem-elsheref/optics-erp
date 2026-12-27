import { useSyncExternalStore } from 'react'

import { branchStore } from './branchStore'

/** The active branch, re-rendering on a switch. Read it once, and use that id for both the key and the request. */
export const useActiveBranch = (): string | null => useSyncExternalStore(branchStore.subscribe, branchStore.get)
