/**
 * Every query key of the app comes from here. Keys start with the tenant, and branch-scoped ones also carry their
 * branch, so neither ever shows what was cached for another.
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
  auth: { me: () => [...root(), 'auth', 'me'] as const },
  permissions: () => [...root(), 'permissions'] as const,
  // Tenant-wide endpoints: the same answer whichever branch is active.
  branches: domain('branches'),
  users: domain('users'),
  /** Forgotten-password requests waiting for a manager. */
  passwordRequests: domain('password-requests'),
  roles: domain('roles'),
  auditEvents: domain('audit-events'),
  /** Customers are read shop-wide (writes carry the branch, reads do not); `lookup` is the duplicate guard's. */
  customers: { ...domain('customers'), lookup: (phone: string) => [...root(), 'customers', 'lookup', phone] as const },
  /** A customer's documents and prescription photos: `list({ customer, page })`. */
  attachments: domain('attachments'),
  /** Prescriptions, shop-wide: `detail(id)`, `list({ paged, customer, page })`, `list({ compare: [a, b] })`. */
  prescriptions: domain('prescriptions'),
  /** Products and brands, shop-wide. What a branch holds of them is under `branchDomain('stock')`. */
  catalog: domain('catalog'),
  /**
   * Suppliers, shop-wide: `list`, `detail(id)`, and a supplier's account (`account(id, 'statement', params)`: statement,
   * purchases, prices, outstanding receipts). `all()` after any write that moves a balance.
   */
  suppliers: {
    ...domain('suppliers'),
    account: (id: string, part: string, params: Record<string, unknown> = {}) =>
      [...root(), 'suppliers', 'account', id, part, params] as const,
  },
  /** Supplier payments and returns, shop-wide lists (`list({ supplier_id, … })`). */
  supplierPayments: domain('supplier-payments'),
  supplierReturns: domain('supplier-returns'),
  /** The home screen's summary, always shop-wide (asked without a branch). */
  dashboard: () => [...root(), 'dashboard'] as const,
  /** Matches a branch domain's keys in every branch, for a write that changes all of them (a product's). */
  inEveryBranch:
    (name: string) =>
    ({ queryKey }: { queryKey: readonly unknown[] }) => {
      const [t, tenant] = root()
      return queryKey[0] === t && queryKey[1] === tenant && queryKey[2] === 'b' && queryKey[4] === name
    },
  /**
   * For data fetched with a `branchId`: give the key and the request the same one (see `useActiveBranch`).
   */
  branchDomain: (name: string) => {
    const all = (branchId: string) => [...root(), 'b', branchId, name] as const
    return {
      all,
      list: (branchId: string, filters: Record<string, unknown> = {}) => [...all(branchId), 'list', filters] as const,
      detail: (branchId: string, id: string) => [...all(branchId), 'detail', id] as const,
    }
  },
}
