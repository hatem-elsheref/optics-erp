import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { maadi, makeMe, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const app = (route = '/') =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )

const menu = async () => within(await screen.findByRole('navigation', { name: ar.nav.label }))
const linkNames = async () => (await menu()).getAllByRole('link').map((link) => link.textContent)

describe('sidebar', () => {
  it('lists only the screens the person may open, and lights the current one', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    app('/users')

    expect(await linkNames()).toEqual([ar.nav.home, ar.nav.roles, ar.nav.users, ar.nav.profile])
    expect((await menu()).getByRole('link', { name: ar.nav.users }).getAttribute('aria-current')).toBe('page')
  })

  it('shows every screen to an owner', async () => {
    signedIn()
    app()

    expect(await linkNames()).toEqual([
      ar.nav.home,
      ar.nav.branches,
      ar.nav.roles,
      ar.nav.users,
      ar.nav.audit,
      ar.nav.profile,
    ])
  })

  it('folds to an icon rail, keeps the names for screen readers, and remembers it', async () => {
    signedIn()
    const { user, unmount } = app()

    await user.click(await screen.findByRole('button', { name: ar.shell.collapse }))

    expect(screen.getByRole('button', { name: ar.shell.expand }).getAttribute('aria-expanded')).toBe('false')
    expect((await menu()).getByRole('link', { name: ar.nav.branches })).toBeTruthy()
    expect(localStorage.getItem('optics.sidebar.rail')).toBe('1')

    unmount()
    app()
    expect(await screen.findByRole('button', { name: ar.shell.expand })).toBeTruthy()
  })

  it('switches the branch from the card and shows the one branch of a single-branch person', async () => {
    signedIn()
    const { user, unmount } = app()

    await user.click(await screen.findByRole('combobox', { name: ar.shell.branch }))
    await user.click(await screen.findByRole('option', { name: 'مدينة نصر' }))

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: ar.shell.branch }).textContent).toContain('مدينة نصر'),
    )
    expect(localStorage.getItem('optics.branch.u1')).toBe('b2')

    unmount()
    signedIn(makeMe({ branches: [maadi] }))
    app()
    expect(await screen.findByText(ar.shell.yourBranch)).toBeTruthy()
    expect(screen.getByText('المعادي')).toBeTruthy()
    expect(screen.queryByRole('combobox', { name: ar.shell.branch })).toBeNull()
  })
})

describe('header', () => {
  it('says where you are', async () => {
    signedIn()
    app('/audit')
    server.use(http.get(url('/api/audit-events'), () => HttpResponse.json({ data: [], meta: { next_cursor: null } })))

    const crumbs = within(await screen.findByRole('navigation', { name: ar.shell.breadcrumb }))
    expect(crumbs.getByText(ar.nav.audit).getAttribute('aria-current')).toBe('page')
    expect(crumbs.getByText('محل')).toBeTruthy()
  })

  it('switches to the light theme and back, and remembers it', async () => {
    signedIn()
    const { user } = app()

    await user.click(await screen.findByRole('button', { name: ar.shell.toLight }))

    expect(document.documentElement.classList.contains('light')).toBe(true)
    expect(localStorage.getItem('optics.theme')).toBe('light')

    await user.click(screen.getByRole('button', { name: ar.shell.toDark }))
    expect(document.documentElement.classList.contains('light')).toBe(false)
    expect(localStorage.getItem('optics.theme')).toBe('dark')
  })

  it('the bell lists the latest activity for whoever may read the log', async () => {
    signedIn()
    server.use(
      http.get(url('/api/audit-events'), () =>
        HttpResponse.json({
          data: [
            {
              id: 'e1',
              occurred_at: new Date().toISOString(),
              actor_name: 'منى',
              branch_id: null,
              event: 'branch.created',
              subject_label: 'المعادي',
              data: {},
              reason: null,
            },
          ],
          meta: { next_cursor: null },
        }),
      ),
    )
    const { user } = app()

    await user.click(await screen.findByRole('button', { name: ar.alerts.title }))

    expect(await screen.findByText(ar.audit.events.branch.created)).toBeTruthy()
    await user.click(screen.getByRole('link', { name: ar.alerts.viewAll }))
    expect(screen.getByTestId('path').textContent).toBe('/audit')
  })

  it('the bell asks nothing of a person who may not read the log', async () => {
    signedIn(makeMe({ permissions: [] }))
    const { user } = app()

    await user.click(await screen.findByRole('button', { name: ar.alerts.title }))

    expect(await screen.findByText(ar.alerts.noAccess)).toBeTruthy()
  })
})

describe('phone shell', () => {
  const phone = () =>
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media) =>
        ({
          matches: false,
          media,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
  afterEach(() => vi.restoreAllMocks())

  it('has one way into the menu: the bar and its "more" sheet, which reaches everything', async () => {
    phone()
    signedIn()
    const { user } = app()

    const bar = within(await screen.findByRole('navigation', { name: ar.shell.quickNav }))
    expect(screen.queryByRole('navigation', { name: ar.nav.label })).toBeNull()
    expect(screen.queryByRole('button', { name: /فتح القائمة/ })).toBeNull()

    const inBar = bar.getAllByRole('link').map((link) => link.textContent)

    await user.click(bar.getByRole('button', { name: ar.shell.more }))
    const sheet = within(await screen.findByRole('dialog'))
    const reached = [...inBar, ...sheet.getAllByRole('link').map((link) => link.textContent)]
    expect(reached.sort()).toEqual(
      [ar.nav.home, ar.nav.branches, ar.nav.roles, ar.nav.users, ar.nav.audit, ar.nav.profile].sort(),
    )
    expect(sheet.getByRole('button', { name: ar.shell.toLight })).toBeTruthy()
    expect(sheet.getByRole('button', { name: ar.common.language })).toBeTruthy()
    expect(sheet.getByRole('button', { name: ar.auth.signOut })).toBeTruthy()
  })

  it('shows the active branch under the title and switches it there', async () => {
    phone()
    signedIn()
    const { user } = app()

    const header = within(await screen.findByRole('banner'))
    await user.click(header.getByRole('combobox', { name: ar.shell.branch }))
    await user.click(await screen.findByRole('option', { name: 'مدينة نصر' }))

    await waitFor(() =>
      expect(header.getByRole('combobox', { name: ar.shell.branch }).textContent).toContain('مدينة نصر'),
    )
    expect(localStorage.getItem('optics.branch.u1')).toBe('b2')
  })

  it('shows the one branch of a single-branch person as plain text', async () => {
    phone()
    signedIn(makeMe({ branches: [maadi] }))
    app()

    const header = within(await screen.findByRole('banner'))
    expect(await header.findByText('المعادي')).toBeTruthy()
    expect(header.queryByRole('combobox')).toBeNull()
  })
})
