import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import type { Role } from '@/lib/roles'
import { csrf, maadi, makeMe, nasrCity, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { listQuery, paged } from '@/test/paged'
import { server, url } from '@/test/server'

import type { User } from './api'

const role = (over: Partial<Role>): Role => ({
  id: 'r2',
  slug: 'cashier',
  name: 'كاشير',
  permissions: [],
  is_system: false,
  users_count: 1,
  ...over,
})
const cashier = role({})
const owner = role({ id: 'r1', slug: 'owner', name: 'المالك', permissions: ['*'], is_system: true })

const sara: User = {
  id: 'u2',
  name: 'سارة',
  phone: '+201112345678',
  username: 'sara',
  role: { id: 'r2', slug: 'cashier', name: 'كاشير' },
  branches: [maadi, nasrCity],
  permissions_grant: ['audit.view'],
  permissions_deny: [],
  is_active: true,
  last_login_at: null,
  created_at: '2026-12-01T10:00:00+00:00',
}

const page = <Row,>(data: Row[]) => paged(data)
const serve = (user: User | null) =>
  server.use(
    http.get(url('/api/users/:id'), () =>
      user
        ? HttpResponse.json({ data: user })
        : HttpResponse.json({ message: 'no', errors: { request: [{ code: 'not_found' }] } }, { status: 404 }),
    ),
  )
const open = (id = 'u2', tab = '') => renderApp(<AppRoutes />, { route: `/users/${id}${tab}` })

beforeEach(() => {
  server.use(
    csrf(),
    http.get(url('/api/roles'), () => page([owner, cashier])),
    http.get(url('/api/branches'), () => page([])),
  )
})

describe('a staff member', () => {
  it('shows who they are, how they sign in, where they work and their overrides', async () => {
    signedIn(makeMe())
    serve(sara)
    open()

    expect(await screen.findByRole('heading', { level: 1, name: sara.name })).toBeTruthy()
    expect(screen.getByText(ar.users.active)).toBeTruthy()
    expect(screen.getAllByText(cashier.name).length).toBeGreaterThan(0)
    expect(screen.getByText(sara.phone!)).toBeTruthy()
    const overview = screen.getByRole('tabpanel')
    expect(within(overview).getByText(maadi.name)).toBeTruthy()
    expect(within(overview).getByText(nasrCity.name)).toBeTruthy()
    expect(screen.getByText(ar.permissions.audit.view)).toBeTruthy()
    expect(screen.getByText(ar.users.never)).toBeTruthy()
    // No back button: the breadcrumb leads back to the list and names the person.
    const crumbs = within(screen.getByRole('navigation', { name: ar.shell.breadcrumb }))
    expect(crumbs.getByRole('link', { name: ar.nav.users }).getAttribute('href')).toBe('/users')
    expect(crumbs.getByText(sara.name).closest('li')?.getAttribute('aria-current')).toBe('page')
  })

  it('offers edit, reset and deactivate, and edits in the sheet', async () => {
    signedIn(makeMe())
    serve(sara)
    const { user } = open()
    await screen.findByRole('heading', { level: 1, name: sara.name })

    expect(screen.getByRole('button', { name: ar.users.resetPassword })).toBeTruthy()
    expect(screen.getByRole('button', { name: ar.users.deactivate })).toBeTruthy()
    const edit = screen.getByRole('button', { name: ar.common.edit })
    await user.click(edit)

    const sheet = await screen.findByRole('dialog', { name: ar.users.edit })
    expect(within(sheet).getByLabelText<HTMLInputElement>(ar.users.name).value).toBe(sara.name)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(edit))
  })

  it('asks before deactivating them', async () => {
    signedIn(makeMe())
    serve(sara)
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.users.deactivate }))

    expect(
      await screen.findByRole('dialog', { name: ar.users.deactivateTitle.replace('{{name}}', sara.name) }),
    ).toBeTruthy()
  })

  it('offers nothing on someone who holds more than you', async () => {
    signedIn(makeMe({ role: { id: 'r5', slug: 'manager', name: 'مدير' }, permissions: ['users.manage'] }))
    serve({ ...sara, role: { id: owner.id, slug: owner.slug, name: owner.name } })
    open()

    expect(await screen.findByText(ar.users.beyond)).toBeTruthy()
    expect(screen.queryByRole('button', { name: ar.common.edit })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.users.resetPassword })).toBeNull()
  })

  it('sends you to your profile for your own password', async () => {
    signedIn(makeMe())
    serve({ ...sara, id: 'u1' })
    open('u1')

    expect((await screen.findByRole('link', { name: ar.users.profile })).getAttribute('href')).toBe('/profile')
    expect(screen.queryByRole('button', { name: ar.users.deactivate })).toBeNull()
    expect(screen.getByRole('button', { name: ar.common.edit })).toBeTruthy()
  })

  it('says when there is no such person', async () => {
    signedIn(makeMe())
    serve(null)
    open('nobody')

    expect(await screen.findByText(ar.users.notFound)).toBeTruthy()
  })
})

describe('activity', () => {
  it('lists what was done to the account, asked by subject', async () => {
    signedIn(makeMe())
    serve(sara)
    let asked: Record<string, string> | null = null
    server.use(
      http.get(url('/api/audit-events'), ({ request }) => {
        asked = listQuery(request)
        return page([
          {
            id: 'e1',
            occurred_at: '2026-12-26T10:00:00+00:00',
            actor_name: 'منى',
            branch_id: null,
            event: 'user.password_reset',
            subject_label: sara.name,
            data: {},
            reason: null,
          },
        ])
      }),
    )
    const { user } = open()

    await user.click(await screen.findByRole('tab', { name: ar.users.activity }))

    expect(await screen.findByText(ar.audit.events.user.password_reset)).toBeTruthy()
    expect(asked).toEqual({ subject_type: 'user', subject_id: 'u2', per_page: '10' })
    expect(screen.getByText(ar.users.by.replace('{{name}}', 'منى'))).toBeTruthy()
  })

  it('has no activity tab without audit.view', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    serve(sara)
    open('u2', '?tab=activity')

    await screen.findByRole('heading', { level: 1, name: sara.name })
    expect(screen.queryByRole('tab', { name: ar.users.activity })).toBeNull()
    expect(screen.getByRole('tab', { name: ar.users.overview, selected: true })).toBeTruthy()
  })
})
