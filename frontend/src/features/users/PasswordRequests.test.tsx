import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import type { Role } from '@/lib/roles'
import { csrf, maadi, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { paged } from '@/test/paged'
import { server, url } from '@/test/server'

import type { PasswordRequest, User } from './api'

const cashier: Role = {
  id: 'r2',
  slug: 'cashier',
  name: 'كاشير',
  permissions: [],
  is_system: false,
  users_count: 1,
}

const hany: User = {
  id: 'u7',
  name: 'هاني',
  phone: '+201012345679',
  username: 'hany',
  role: { id: 'r2', slug: 'cashier', name: 'كاشير' },
  branches: [maadi],
  permissions_grant: [],
  permissions_deny: [],
  is_active: true,
  last_login_at: null,
  pending_password_request: { created_at: '2026-12-28T09:12:00+00:00' },
  must_change_password: false,
}

const request: PasswordRequest = {
  id: 'pr1',
  status: 'pending',
  created_at: '2026-12-28T09:12:00+00:00',
  requested_ip: '41.33.1.2',
  user_agent: 'Mozilla/5.0',
  user: {
    id: hany.id,
    name: hany.name,
    phone: hany.phone,
    username: hany.username,
    role: hany.role,
    branches: [maadi],
  },
}

/** The pending list; after an answer it is empty. */
function requests(rows: PasswordRequest[]) {
  let current = rows
  server.use(http.get(url('/api/password-requests'), () => paged(current)))
  return { clear: () => void (current = []) }
}

beforeEach(() => {
  signedIn()
  server.use(
    csrf(),
    http.get(url('/api/roles'), () => paged([cashier])),
    http.get(url('/api/branches'), () => paged([])),
    http.get(url('/api/users'), () => paged([hany])),
    http.get(url('/api/users/:id'), () => HttpResponse.json({ data: hany })),
  )
})

const tab = (name: RegExp) => screen.findByRole('tab', { name })

describe('password requests (managers)', () => {
  it('counts the waiting requests on the tab and marks the person in the staff list', async () => {
    requests([request])
    renderApp(<AppRoutes />, { route: '/users' })

    const requestsTab = await tab(new RegExp(ar.users.requestsTab))
    await waitFor(() => expect(requestsTab.textContent).toContain('1'))
    const row = (await screen.findByRole('link', { name: hany.name })).closest('tr')!
    expect(within(row).getByText(ar.users.pendingBadge)).toBeTruthy()
  })

  it('lists them with who, where and when, and sets a generated temporary password', async () => {
    const list = requests([request])
    let body: unknown
    server.use(
      http.put(url('/api/users/u7/password'), async ({ request: sent }) => {
        body = await sent.json()
        list.clear()
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user } = renderApp(<AppRoutes />, { route: '/users?view=requests' })

    const table = await screen.findByRole('table', { name: ar.users.requestsLabel })
    const row = within(table).getByRole('link', { name: hany.name }).closest('tr')!
    expect(within(row).getByText(maadi.name)).toBeTruthy()
    expect(within(row).getByRole('time')).toBeTruthy()

    await user.click(within(row).getByRole('button', { name: ar.users.setTemporary }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(ar.users.temporaryBody)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: ar.password.generate }))
    const shown = within(dialog).getByText(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/).textContent
    expect(within(dialog).getByRole('button', { name: new RegExp(ar.password.copyWhat) })).toBeTruthy()
    expect(within(dialog).getByLabelText<HTMLInputElement>(ar.users.newPassword).value).toBe(shown)
    expect(within(dialog).getByLabelText<HTMLInputElement>(ar.users.confirmPassword).value).toBe(shown)

    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    expect(await screen.findByText(ar.users.passwordReset)).toBeTruthy()
    expect(body).toEqual({ password: shown })
    expect(await screen.findByText(ar.users.requestsEmpty)).toBeTruthy()
  })

  it('dismisses one after asking', async () => {
    const list = requests([request])
    let dismissed = false
    server.use(
      http.post(url('/api/password-requests/pr1/dismiss'), () => {
        dismissed = true
        list.clear()
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user } = renderApp(<AppRoutes />, { route: '/users?view=requests' })

    await user.click(await screen.findByRole('button', { name: ar.users.dismissTitle.replace('{{name}}', hany.name) }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(ar.users.dismissBody)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: ar.users.dismiss }))

    expect(await screen.findByText(ar.users.dismissed)).toBeTruthy()
    expect(dismissed).toBe(true)
    expect(await screen.findByText(ar.users.requestsEmpty)).toBeTruthy()
  })

  it('says when someone else already handled it', async () => {
    requests([request])
    server.use(
      http.post(url('/api/password-requests/pr1/dismiss'), () =>
        HttpResponse.json(
          { message: 'x', errors: { request: [{ code: 'not_pending', params: {} }] } },
          { status: 422 },
        ),
      ),
    )
    const { user } = renderApp(<AppRoutes />, { route: '/users?view=requests' })

    await user.click(await screen.findByRole('button', { name: ar.users.dismissTitle.replace('{{name}}', hany.name) }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: ar.users.dismiss }))

    expect(await screen.findByText(ar.errors.not_pending)).toBeTruthy()
  })

  it('shows a calm empty state when nobody is waiting', async () => {
    requests([])
    renderApp(<AppRoutes />, { route: '/users?view=requests' })

    expect(await screen.findByText(ar.users.requestsEmpty)).toBeTruthy()
    expect(screen.getByText(ar.users.requestsEmptyHint)).toBeTruthy()
  })

  it('puts a banner with the same answers on the person’s page', async () => {
    requests([request])
    const { user } = renderApp(<AppRoutes />, { route: '/users/u7' })

    const banner = await screen.findByRole('region', { name: ar.users.pendingBadge })
    expect(banner.textContent).toContain(ar.users.pendingBanner.replace('{{name}}', hany.name))
    expect(await within(banner).findByRole('button', { name: ar.users.dismiss })).toBeTruthy()
    await user.click(within(banner).getByRole('button', { name: ar.users.setTemporary }))
    expect(await screen.findByRole('dialog', { name: ar.users.resetTitle.replace('{{name}}', hany.name) })).toBeTruthy()
  })

  it('shows the password_like_login refusal under the password', async () => {
    requests([request])
    server.use(
      http.put(url('/api/users/u7/password'), () =>
        HttpResponse.json(
          { message: 'x', errors: { password: [{ code: 'password_like_login', params: {} }] } },
          { status: 422 },
        ),
      ),
    )
    const { user } = renderApp(<AppRoutes />, { route: '/users?view=requests' })

    await user.click(await screen.findByRole('button', { name: ar.users.setTemporary }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(ar.users.newPassword), '01012345679')
    await user.type(within(dialog).getByLabelText(ar.users.confirmPassword), '01012345679')
    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    expect(await within(dialog).findByText(ar.errors.password_like_login)).toBeTruthy()
  })
})
