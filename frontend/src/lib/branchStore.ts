/** The active branch: sent as X-Branch-Id, part of branch-scoped query keys, remembered per user. */
const key = (userId: string) => `optics.branch.${userId}`

let user: string | null = null
let branch: string | null = null
const listeners = new Set<() => void>()

function change(next: string | null) {
  if (next === branch) return
  branch = next
  listeners.forEach((listener) => listener())
}

// Storage can be refused (private mode, quota); the choice then lasts as long as the tab.
function remembered(userId: string): string | null {
  try {
    return localStorage.getItem(key(userId))
  } catch {
    return null
  }
}

function remember(userId: string, id: string) {
  try {
    localStorage.setItem(key(userId), id)
  } catch {
    /* see above */
  }
}

export const branchStore = {
  get: (): string | null => branch,

  /** Call once `/auth/me` answers: the user's last branch if still allowed, else the first. */
  load(userId: string, allowedIds: readonly string[]): void {
    user = userId
    const last = remembered(userId)
    change(last !== null && allowedIds.includes(last) ? last : (allowedIds[0] ?? null))
  },

  set(id: string): void {
    if (user !== null) remember(user, id)
    change(id)
  },

  /** On sign-out. What was remembered stays for next time. */
  clear(): void {
    user = null
    change(null)
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
}
