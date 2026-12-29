import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import type { Role } from '@/lib/roles'
import { maadi, makeMe, nasrCity, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { searchOf } from '@/test/search'
import { listQuery, paged } from '@/test/paged'
import { pick } from '@/test/pick'
import { server, url } from '@/test/server'
import { filtersButton, moreFilters } from '@/test/filters'

import type { User } from './api'

const cashier: Role = { id: 'r2', slug: 'cashier', name: 'كاشير', permissions: [], is_system: false, users_count: 1 }
const sara: User = {
  id: 'u2',
  name: 'سارة',
  phone: '+201112345678',
  username: 'sara',
  role: { id: 'r2', slug: 'cashier', name: 'كاشير' },
  branches: [maadi],
  permissions_grant: [],
  permissions_deny: [],
  is_active: true,
  last_login_at: null,
  created_at: '2026-12-01T10:00:00+00:00',
}

const page = <Row,>(data: Row[]) => paged(data)

/** Serves the staff list, and collects the query string of each read. */
function reads(answer: (query: Record<string, string>) => User[] = () => [sara]) {
  const seen: Record<string, string>[] = []
  server.use(
    http.get(url('/api/users'), ({ request }) => {
      const query = listQuery(request)
      seen.push(query)
      return page(answer(query))
    }),
  )
  return seen
}

const open = (route = '/users') =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )
const row = async (name: string) => (await screen.findByRole('cell', { name })).closest('tr')!

beforeEach(() => {
  signedIn(makeMe())
  server.use(
    http.get(url('/api/roles'), () => page([cashier])),
    http.get(url('/api/branches'), () =>
      page([maadi, nasrCity].map((branch) => ({ ...branch, phone: null, address: null, is_active: true }))),
    ),
  )
})

describe('staff search and filters', () => {
  it('searches once typing pauses, in the URL and the request', async () => {
    const seen = reads()
    const { user } = open()
    await row(sara.name)

    await user.type(screen.getByRole('searchbox', { name: ar.users.search }), '0111')

    await waitFor(() => expect(seen.at(-1)).toEqual({ q: '0111' }))
    expect(seen).toHaveLength(2)
    expect(searchOf(screen.getByTestId('path'))).toEqual({ q: '0111' })
  })

  it('filters by role, branch and status, and clears them', async () => {
    const seen = reads()
    const { user } = open('/users?sort=-last_login_at')
    await row(sara.name)

    // Role and status are in view; the branch is behind "Filters".
    await pick(user, ar.users.role, cashier.name, screen.getByRole('group', { name: ar.list.filters }))
    await pick(user, ar.users.status, ar.users.inactive, screen.getByRole('group', { name: ar.list.filters }))
    await pick(user, ar.users.branch, nasrCity.name, await moreFilters(user))
    expect(filtersButton().textContent).toContain('1')

    await waitFor(() =>
      expect(seen.at(-1)).toEqual({
        role_id: 'r2',
        branch_id: nasrCity.id,
        status: 'inactive',
        sort: '-last_login_at',
      }),
    )
    // "Clear filters" is the last thing in the popover too.
    const panel = screen.getByRole('dialog', { name: ar.list.moreFilters })
    expect(within(panel).getAllByRole('button').at(-1)!.textContent).toBe(ar.list.clearFilters)
    await user.click(within(panel).getByRole('button', { name: ar.list.clearFilters }))
    await waitFor(() => expect(searchOf(screen.getByTestId('path'))).toEqual({ sort: '-last_login_at' }))
  })

  it('sorts by the last sign-in from its header', async () => {
    const seen = reads()
    const { user } = open()
    await row(sara.name)
    const header = screen.getByRole('columnheader', { name: new RegExp(ar.users.lastLogin) })

    await user.click(within(header).getByRole('button'))
    await waitFor(() => expect(seen.at(-1)).toEqual({ sort: 'last_login_at' }))
    await user.click(within(header).getByRole('button'))
    await waitFor(() => expect(seen.at(-1)).toEqual({ sort: '-last_login_at' }))
    expect(header.getAttribute('aria-sort')).toBe('descending')
    expect(screen.getByRole('columnheader', { name: new RegExp(ar.users.name) }).getAttribute('aria-sort')).toBe('none')
  })

  it('tells "no staff yet" from "no results"', async () => {
    reads(() => [])
    const { user } = open('/users?status=inactive')

    expect(await screen.findByText(ar.list.noResults)).toBeTruthy()
    await user.click(screen.getAllByRole('button', { name: ar.list.clearFilters }).at(-1)!)

    expect(await screen.findByText(ar.users.empty)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: ar.users.add })).toHaveLength(2)
  })

  it('links each name to the person', async () => {
    reads()
    open()

    expect((await screen.findByRole('link', { name: sara.name })).getAttribute('href')).toBe('/users/u2')
  })
})

describe('export', () => {
  const create = vi.fn(() => 'blob:users')
  const clicked: HTMLAnchorElement[] = []

  beforeEach(() => {
    URL.createObjectURL = create
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this)
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    clicked.length = 0
  })

  it('downloads the CSV with the filters on screen, named by the server', async () => {
    reads()
    let asked: Record<string, string> | null = null
    server.use(
      http.get(url('/api/users/export'), ({ request }) => {
        asked = Object.fromEntries(new URL(request.url).searchParams)
        return new HttpResponse('name\nسارة\n', {
          headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename=users-2026-12-27.csv' },
        })
      }),
    )
    const { user } = open('/users?q=sa&status=active&sort=-name')
    await row(sara.name)

    await user.click(screen.getByRole('button', { name: ar.list.export }))

    await waitFor(() => expect(clicked).toHaveLength(1))
    expect(asked).toEqual({ q: 'sa', status: 'active', sort: '-name' })
    expect(clicked[0]!.download).toBe('users-2026-12-27.csv')
    expect(create).toHaveBeenCalled()
  })

  it('says why an export failed', async () => {
    reads()
    server.use(
      http.get(url('/api/users/export'), () =>
        HttpResponse.json({ message: 'no', errors: { request: [{ code: 'forbidden' }] } }, { status: 403 }),
      ),
    )
    const { user } = open()
    await row(sara.name)

    await user.click(screen.getByRole('button', { name: ar.list.export }))

    expect(await screen.findByText(ar.errors.forbidden)).toBeTruthy()
    expect(clicked).toHaveLength(0)
  })
})
