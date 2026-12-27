/** What the backend writes to a shop's trail: the choices of the event filter. Each has `audit.events.<event>`. */
export const EVENTS = [
  'auth.login',
  'auth.login_failed',
  'auth.password_changed',
  'user.created',
  'user.updated',
  'user.password_reset',
  'user.activated',
  'user.deactivated',
  'role.created',
  'role.updated',
  'role.deleted',
  'branch.created',
  'branch.updated',
  'branch.activated',
  'branch.deactivated',
] as const
