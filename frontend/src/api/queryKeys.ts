import { branchStore } from '@/lib/branchStore'

/**
 * Every query key of the app comes from here. Keys start with the tenant, and branch-scoped ones also carry the
 * active branch, so switching either never shows what was cached for the other.
 */
const root = () => ['t', window.location.hostname] as const

/** `all()` to invalidate a whole domain, `list(params)` and `detail(id)` under it. */
function domain<Name extends string>(name: Name) {
  const all = () => [...root(), name] as const
  return {
    all,
    list: (params: Record<string, unknown> = {}) => [...all(), 'list', params] as const,
    detail: (id: string) => [...all(), 'detail', id] as const,
  }
}

export const queryKeys = {
  all: root,
  me: () => [...root(), 'auth', 'me'] as const,
  permissions: () => [...root(), 'permissions'] as const,
  // Tenant-wide endpoints: the same answer whichever branch is active.
  branches: domain('branches'),
  users: domain('users'),
  roles: domain('roles'),
  auditEvents: domain('audit-events'),
  /** For anything fetched with `branchScoped: true`. */
  inBranch: (name: string, ...parts: readonly unknown[]) =>
    [...root(), 'b', branchStore.get(), name, ...parts] as const,
}
