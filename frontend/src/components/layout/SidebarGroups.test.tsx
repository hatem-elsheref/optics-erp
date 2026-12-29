import { screen, waitFor, within } from '@testing-library/react'
import { http } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { setAppearance } from '@/lib/appearance'
import ar from '@/i18n/ar.json'
import { makeMe, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const everything = [
  'customers.view',
  'products.view',
  'stock.transfer',
  'suppliers.view',
  'purchases.manage',
  'branches.manage',
  'branches.all',
  'users.manage',
  'roles.manage',
  'audit.view',
]

const app = (route = '/') => renderApp(<AppRoutes />, { route })
const nav = async () => await screen.findByRole('navigation', { name: ar.nav.label })
/** The menu's links and group buttons, in order, by their text. */
const entries = async () => [...(await nav()).querySelectorAll('a, button')].map((el) => el.textContent)
const group = async (name: string) => within(await nav()).getByRole('button', { name })

describe('sidebar groups', () => {
  it('shows home and customers alone, then the groups in order, and settings at the foot', async () => {
    signedIn(makeMe({ permissions: everything }))
    app()

    expect(await entries()).toEqual([
      ar.nav.home,
      ar.nav.customers,
      ar.nav.groups.inventory,
      ar.nav.groups.purchases,
      ar.nav.groups.management,
      ar.nav.settings,
    ])
    // Profile lives in the user menu, not the sidebar.
    expect(within(await nav()).queryByRole('link', { name: ar.nav.profile })).toBeNull()
  })

  it('lists only what the person may open, and leaves out a group with nothing in it', async () => {
    signedIn(makeMe({ permissions: ['users.manage', 'roles.manage', 'branches.manage'] }))
    const { user } = app()

    await user.click(await group(ar.nav.groups.management))

    expect(await entries()).toEqual([
      ar.nav.home,
      ar.nav.groups.management,
      ar.nav.branches,
      ar.nav.users,
      ar.nav.roles,
      ar.nav.settings,
    ])
  })

  it('shows a group left with one screen as a plain link', async () => {
    signedIn(makeMe({ permissions: ['audit.view'] }))
    app()

    expect(await entries()).toEqual([ar.nav.home, ar.nav.audit, ar.nav.settings])
  })

  it('opens and closes a group, and remembers it', async () => {
    signedIn()
    const { user, unmount } = app()

    const header = await group(ar.nav.groups.management)
    expect(header.getAttribute('aria-expanded')).toBe('false')
    expect(within(await nav()).queryByRole('link', { name: ar.nav.users })).toBeNull()

    await user.click(header)

    expect(header.getAttribute('aria-expanded')).toBe('true')
    const panel = document.getElementById(header.getAttribute('aria-controls')!)!
    expect(within(panel).getByRole('link', { name: ar.nav.users })).toBeTruthy()

    unmount()
    app()
    expect((await group(ar.nav.groups.management)).getAttribute('aria-expanded')).toBe('true')

    await user.click(await group(ar.nav.groups.management))
    await waitFor(() =>
      expect(
        within(screen.getByRole('navigation', { name: ar.nav.label })).queryByRole('link', { name: ar.nav.users }),
      ).toBeNull(),
    )
  })

  it('opens the group that holds the current page, and lights only the page', async () => {
    signedIn(makeMe({ permissions: ['products.view', 'stock.transfer'] }))
    server.use(http.get(url('/api/stock/transfers'), () => paged([], { total: 0 })))
    app('/stock/transfers')

    const header = await group(ar.nav.groups.inventory)
    expect(header.getAttribute('aria-expanded')).toBe('true')
    const menu = within(await nav())
    await waitFor(() =>
      expect(menu.getByRole('link', { name: ar.nav.transfers }).getAttribute('aria-current')).toBe('page'),
    )
    expect(menu.getByRole('link', { name: ar.nav.stock }).getAttribute('aria-current')).toBeNull()
  })

  it('points the chevron of a closed group toward the end of the line', async () => {
    signedIn()
    app()

    const header = await group(ar.nav.groups.management)
    // Arabic reads right to left: the end of the line is on the left.
    expect(header.querySelector('svg.lucide-chevron-left')).not.toBeNull()
  })

  it('in the rail, a group is one icon whose panel opens on focus, takes the keyboard, and closes on Escape', async () => {
    signedIn()
    setAppearance({ sideMode: 'rail' })
    const { user } = app()

    const header = await group(ar.nav.groups.management)
    header.focus()

    const panel = within(await screen.findByRole('dialog', { name: ar.nav.groups.management }))
    expect(panel.getByRole('link', { name: ar.nav.users })).toBeTruthy()
    expect(document.activeElement).toBe(header)

    await user.keyboard('{Enter}')
    await waitFor(() => expect(document.activeElement).toBe(panel.getByRole('link', { name: ar.nav.branches })))

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: ar.nav.groups.management })).toBeNull())
    expect(document.activeElement).toBe(header)
  })
})

describe('"more" sheet sections', () => {
  it('lays the screens the bar has no room for under their group titles', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media) =>
        ({
          matches: false,
          media,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
    signedIn(makeMe({ permissions: everything }))
    const { user } = app()

    await user.click(await screen.findByRole('button', { name: ar.shell.more }))
    const sheet = within(await screen.findByRole('dialog'))
    const titles = sheet.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual([ar.nav.groups.inventory, ar.nav.groups.purchases, ar.nav.groups.management])

    const inventory = within(sheet.getByRole('list', { name: ar.nav.groups.inventory }))
    expect(inventory.getAllByRole('link').map((l) => l.textContent)).toEqual([ar.nav.stock, ar.nav.transfers])
    vi.restoreAllMocks()
  })
})
