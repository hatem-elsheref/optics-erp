import { http, HttpResponse } from 'msw'

import type { Me } from '@/lib/session'

import { server, url } from './server'

export const maadi = { id: 'b1', code: 'MAA', name: 'المعادي', kind: 'shop' as const }
export const nasrCity = { id: 'b2', code: 'NSR', name: 'مدينة نصر', kind: 'shop' as const }

export const makeMe = (over: Partial<Me> = {}): Me => ({
  id: 'u1',
  name: 'منى',
  phone: '+201012345678',
  username: 'mona',
  locale: 'ar',
  role: { id: 'r1', slug: 'owner', name: 'المدير' },
  permissions: ['branches.manage', 'branches.all', 'users.manage', 'roles.manage', 'audit.view'],
  must_change_password: false,
  branches: [maadi, nasrCity],
  tenant: { name: 'محل', status: 'active', trial_ends_at: null, max_branches: 3, max_users: 10 },
  ...over,
})

export const signedIn = (me: Me = makeMe()) =>
  server.use(http.get(url('/api/auth/me'), () => HttpResponse.json({ data: me })))

/** The same person, with a warehouse as their active branch. */
export const inWarehouse = (me: Me): Me => ({ ...me, branches: [{ ...maadi, kind: 'warehouse' }] })

export const unauthenticated = () =>
  HttpResponse.json(
    { message: 'Unauthenticated.', errors: { request: [{ code: 'unauthenticated' }] } },
    { status: 401 },
  )

export const csrf = () => http.get(url('/sanctum/csrf-cookie'), () => new HttpResponse(null, { status: 204 }))
