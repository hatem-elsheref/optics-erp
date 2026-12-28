import { screen, waitFor, within } from '@testing-library/react'
import { http } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { setAppearance } from '@/lib/appearance'
import type { User } from '@/lib/users'
import { makeMe, maadi, nasrCity, signedIn } from '@/test/me'
import { listQuery, paged } from '@/test/paged'
import { Path } from '@/test/Path'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { searchOf } from '@/test/search'
import { server, url } from '@/test/server'

/** The staff screen stands for every list: they share the toolbar, the table and the pager. */
const person = (index: number): User => ({
  id: `u${index}`,
  name: `موظف ${index}`,
  phone: `+2010000000${String(index).padStart(2, '0')}`,
  username: `staff${index}`,
  role: { id: 'r2', slug: 'cashier', name: 'كاشير' },
  branches: [maadi],
  permissions_grant: [],
  permissions_deny: [],
  is_active: true,
  last_login_at: null,
})

function staff(total = 240) {
  const seen: Record<string, string>[] = []
  server.use(
    http.get(url('/api/users'), ({ request }) => {
      const query = listQuery(request)
      seen.push(query)
      const page = Number(query.page ?? 1)
      const perPage = Number(query.per_page ?? 15)
      const rows = Array.from({ length: Math.min(perPage, total - (page - 1) * perPage) }, (_, i) =>
        person((page - 1) * perPage + i + 1),
      )
      return paged(rows, { total, page, perPage })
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
const pager = () => screen.getByRole('navigation', { name: ar.list.pagination })
const pageButton = (page: number) => within(pager()).getByRole('button', { name: `صفحة ${page}` })
const shownPages = () =>
  Array.from(pager().querySelectorAll('li'))
    .filter((item) => !item.classList.contains('sm:hidden'))
    .map((item) => item.textContent?.trim())
    .filter((text) => text && /^(\d+|…)$/.test(text))
const range = () => pager().querySelector('[data-slot="range"]')?.textContent

beforeEach(() => {
  signedIn(makeMe())
  server.use(
    http.get(url('/api/roles'), () =>
      paged([{ id: 'r2', slug: 'cashier', name: 'كاشير', permissions: [], is_system: false, users_count: 1 }]),
    ),
    http.get(url('/api/branches'), () =>
      paged([maadi, nasrCity].map((branch) => ({ ...branch, phone: null, address: null, is_active: true }))),
    ),
  )
})

describe('list toolbar', () => {
  it('keeps one order: search, filters, then "clear filters" last, disabled until something is set', async () => {
    staff(3)
    const { user } = open()
    await screen.findByRole('cell', { name: 'موظف 1' })
    const group = screen.getByRole('group', { name: ar.list.filters })
    const controls = Array.from(group.querySelectorAll<HTMLElement>('input, button'))

    expect(controls[0]!.getAttribute('type')).toBe('search')
    const clear = controls.at(-1) as HTMLButtonElement
    expect(clear.textContent).toBe(ar.list.clearFilters)
    expect(clear.disabled).toBe(true)
    // Export and columns are apart from the filters.
    expect(within(group).queryByRole('button', { name: ar.list.export })).toBeNull()

    await pick(user, ar.users.status, ar.users.inactive, group)
    await waitFor(() => expect(clear.disabled).toBe(false))
    await user.click(clear)
    await waitFor(() => expect(clear.disabled).toBe(true))
  })
})

describe('pager', () => {
  it('says where you are and numbers the pages, with gaps', async () => {
    staff()
    open()
    await screen.findByRole('cell', { name: 'موظف 1' })

    expect(range()).toBe('عرض 1–15 من 240')
    expect(shownPages()).toEqual(['1', '2', '…', '16'])
    expect(pageButton(1).getAttribute('aria-current')).toBe('page')
    expect(pageButton(2).getAttribute('aria-current')).toBeNull()
    expect(within(pager()).getByRole<HTMLButtonElement>('button', { name: ar.list.previousPage }).disabled).toBe(true)
    // First and last are reached through the numbers: no separate buttons.
    expect(within(pager()).queryByRole('button', { name: /الأولى|الأخيرة/ })).toBeNull()
  })

  it('shows only the words and the rows menu when everything fits on one page', async () => {
    staff(3)
    open()
    await screen.findByRole('cell', { name: 'موظف 1' })

    expect(range()).toBe('عرض 1–3 من 3')
    expect(within(pager()).getByRole('button', { name: ar.list.perPage }).textContent).toContain('15')
    expect(within(pager()).queryByRole('button', { name: ar.list.previousPage })).toBeNull()
    expect(within(pager()).queryByRole('button', { name: ar.list.nextPage })).toBeNull()
  })

  it('jumps to a typed page from the "…" of a gap', async () => {
    const seen = staff()
    const { user } = open()
    await screen.findByRole('cell', { name: 'موظف 1' })

    await user.click(within(pager()).getByRole('button', { name: ar.list.goToPage }))
    await user.type(await screen.findByRole('spinbutton', { name: ar.list.goToPage }), '9{Enter}')
    await screen.findByRole('cell', { name: 'موظف 121' })
    expect(searchOf(screen.getByTestId('path'))).toEqual({ page: '9' })
    expect(seen.at(-1)).toEqual({ page: '9' })
    expect(pageButton(9).getAttribute('aria-current')).toBe('page')

    // A number past the end goes to the last page.
    await user.click(within(pager()).getAllByRole('button', { name: ar.list.goToPage })[0]!)
    await user.type(await screen.findByRole('spinbutton', { name: ar.list.goToPage }), '99{Enter}')
    await screen.findByRole('cell', { name: 'موظف 226' })
    expect(searchOf(screen.getByTestId('path'))).toEqual({ page: '16' })
  })

  it('turns pages from the numbers and the arrows, with the page in the URL', async () => {
    const seen = staff()
    const { user } = open('/users?page=5')
    await screen.findByRole('cell', { name: 'موظف 61' })
    expect(shownPages()).toEqual(['1', '…', '4', '5', '6', '…', '16'])

    await user.click(pageButton(6))
    await screen.findByRole('cell', { name: 'موظف 76' })
    expect(searchOf(screen.getByTestId('path'))).toEqual({ page: '6' })
    expect(seen.at(-1)).toEqual({ page: '6' })

    await user.click(within(pager()).getByRole('button', { name: ar.list.nextPage }))
    await screen.findByRole('cell', { name: 'موظف 91' })
    expect(searchOf(screen.getByTestId('path'))).toEqual({ page: '7' })

    await user.click(pageButton(16))
    await screen.findByRole('cell', { name: 'موظف 226' })
    await user.click(within(pager()).getByRole('button', { name: ar.list.previousPage }))
    await screen.findByRole('cell', { name: 'موظف 211' })
    await user.click(pageButton(1))
    await screen.findByRole('cell', { name: 'موظف 1' })
    expect(searchOf(screen.getByTestId('path'))).toEqual({})
  })

  it('goes back to page 1 when a filter changes', async () => {
    const seen = staff()
    const { user } = open('/users?page=3')
    await screen.findByRole('cell', { name: 'موظف 31' })

    await pick(user, ar.users.status, ar.users.active, screen.getByRole('group', { name: ar.list.filters }))
    await waitFor(() => expect(seen.at(-1)).toEqual({ status: 'active' }))
    expect(searchOf(screen.getByTestId('path'))).toEqual({ status: 'active' })
  })

  it('changes the rows per page, keeps the choice, and starts from page 1', async () => {
    const seen = staff()
    const { user } = open('/users?page=2')
    await screen.findByRole('cell', { name: 'موظف 16' })

    await pick(user, ar.list.perPage, '50', pager())
    await waitFor(() => expect(seen.at(-1)).toEqual({ per_page: '50' }))
    await waitFor(() => expect(range()).toBe('عرض 1–50 من 240'))
    expect(within(pager()).getByRole('button', { name: ar.list.perPage }).textContent).toContain('50')
    expect(localStorage.getItem('optics.pageSize')).toBe('50')
  })
})

describe('table', () => {
  it('sorts from a header, server-side, and says so with aria-sort', async () => {
    const seen = staff(3)
    const { user } = open()
    await screen.findByRole('cell', { name: 'موظف 1' })
    const name = screen.getByRole('columnheader', { name: new RegExp(ar.users.name) })
    expect(name.getAttribute('aria-sort')).toBe('ascending')

    await user.click(within(name).getByRole('button'))
    await waitFor(() => expect(seen.at(-1)).toEqual({ sort: '-name' }))
    expect(name.getAttribute('aria-sort')).toBe('descending')
  })

  it('switches columns off from the column menu, and remembers it in this browser', async () => {
    staff(3)
    const { user, unmount } = open()
    await screen.findByRole('cell', { name: 'موظف 1' })
    expect(screen.getByRole('columnheader', { name: ar.users.phone })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: ar.list.columns }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: ar.users.phone }))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('columnheader', { name: ar.users.phone })).toBeNull()
    expect(JSON.parse(localStorage.getItem('optics.table.users.columns')!)).toEqual({ phone: false })

    unmount()
    open()
    await screen.findByRole('cell', { name: 'موظف 1' })
    expect(screen.queryByRole('columnheader', { name: ar.users.phone })).toBeNull()
  })
})

describe('table style', () => {
  const box = () => document.querySelector<HTMLElement>('[data-slot="table-box"]')!

  it('draws the classic card by default, with a sticky header', async () => {
    staff(3)
    open()
    await screen.findByRole('cell', { name: 'موظف 1' })
    expect(document.documentElement.dataset.table).toBe('classic')
    expect(box().dataset.style).toBe('classic')
    expect(box().querySelector('thead')?.className).toContain('sticky')
  })

  it('draws floating rows with the same rows, header and pager, and can let the header scroll away', async () => {
    setAppearance({ tableStyle: 'floating', tableSticky: false })
    staff(40)
    const { user } = open()
    await screen.findByRole('cell', { name: 'موظف 1' })
    expect(document.documentElement.dataset.table).toBe('floating')
    expect(box().dataset.style).toBe('floating')
    expect(box().querySelector('thead')?.className).not.toContain('sticky')
    expect(screen.getAllByRole('row')).toHaveLength(16)
    await user.click(pageButton(2))
    expect(await screen.findByRole('cell', { name: 'موظف 16' })).toBeTruthy()
  })

  it('stripes rows only in the classic style', async () => {
    const root = document.documentElement
    setAppearance({ tableZebra: true })
    expect(root.hasAttribute('data-zebra')).toBe(true)
    setAppearance({ tableStyle: 'floating' })
    expect(root.hasAttribute('data-zebra')).toBe(false)
    setAppearance({ tableStyle: 'classic' })
    expect(root.hasAttribute('data-zebra')).toBe(true)
  })
})
