import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { getAppearance, setAppearance } from '@/lib/appearance'
import ar from '@/i18n/ar.json'
import { maadi, makeMe, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { meta, paged } from '@/test/paged'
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
/** Whether a menu link shows only its icon (its name kept for screen readers). */
const labelHidden = (name: string) => screen.getByRole('link', { name }).querySelector('span.sr-only') !== null
const linkNames = async () => (await menu()).getAllByRole('link').map((link) => link.textContent)

describe('sidebar', () => {
  it('lists only the screens the person may open, and lights the current one', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    app('/users')

    // The group holding the page opens itself; the profile is in the user menu.
    expect(await linkNames()).toEqual([ar.nav.home, ar.nav.users, ar.nav.roles, ar.nav.settings])
    expect((await menu()).getByRole('link', { name: ar.nav.users }).getAttribute('aria-current')).toBe('page')
  })

  it('lights a screen inside another (transfers in stock) and not the outer one too', async () => {
    signedIn(makeMe({ permissions: ['products.view', 'stock.transfer'] }))
    server.use(http.get(url('/api/stock/transfers'), () => paged([], { total: 0 })))
    app('/stock/transfers')

    const links = await menu()
    await waitFor(() =>
      expect(links.getByRole('link', { name: ar.nav.transfers }).getAttribute('aria-current')).toBe('page'),
    )
    expect(links.getByRole('link', { name: ar.nav.stock }).getAttribute('aria-current')).toBeNull()
  })

  it("folds an owner's admin screens into one group, closed until asked", async () => {
    signedIn()
    app()

    expect(await linkNames()).toEqual([ar.nav.home, ar.nav.settings])
    expect((await menu()).getByRole('button', { name: ar.nav.groups.management })).toBeTruthy()
  })

  it('folds to an icon rail, keeps the names for screen readers, and remembers it', async () => {
    signedIn()
    const { user, unmount } = app()

    await user.click(await screen.findByRole('button', { name: ar.shell.collapse }))

    expect(screen.getByRole('button', { name: ar.shell.expand }).getAttribute('aria-expanded')).toBe('false')
    expect((await menu()).getByRole('link', { name: ar.nav.home })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('optics.appearance')!)).toMatchObject({ sideMode: 'rail' })

    unmount()
    app()
    expect(await screen.findByRole('button', { name: ar.shell.expand })).toBeTruthy()
  })

  it('opens in the width chosen in Settings, and the fold button keeps the setting in step', async () => {
    signedIn()
    setAppearance({ sideMode: 'rail' })
    const { user } = app()

    const fold = await screen.findByRole('button', { name: ar.shell.expand })
    expect(document.querySelector('aside')?.dataset.sideMode).toBe('rail')
    expect(labelHidden(ar.nav.home)).toBe(true)

    await user.click(fold)

    expect(getAppearance().sideMode).toBe('normal')
    expect(document.querySelector('aside')?.dataset.sideMode).toBe('normal')
    expect(labelHidden(ar.nav.home)).toBe(false)
  })

  it('a hover rail opens over the page while the pointer or the keyboard is in it', async () => {
    signedIn()
    setAppearance({ sideMode: 'hover' })
    const { user } = app()

    await screen.findByRole('button', { name: ar.shell.expand })
    const aside = document.querySelector('aside')!
    expect(aside.className).toContain('w-[72px]')
    expect(labelHidden(ar.nav.home)).toBe(true)

    await user.hover(aside.firstElementChild!)
    await waitFor(() => expect(labelHidden(ar.nav.home)).toBe(false))
    // Over the page: the column keeps its rail width.
    expect(aside.className).toContain('w-[72px]')
    // Not open for good: the button still offers to pin it.
    expect(screen.getByRole('button', { name: ar.shell.expand })).toBeTruthy()

    await user.unhover(aside.firstElementChild!)
    await waitFor(() => expect(labelHidden(ar.nav.home)).toBe(true))

    await user.click(screen.getByRole('button', { name: ar.shell.expand }))
    expect(getAppearance().sideMode).toBe('normal')
  })

  it('wears the sidebar style chosen in Settings', async () => {
    signedIn()
    setAppearance({ sideLook: 'brand' })
    app()

    await menu()
    expect(document.querySelector('aside .side')?.getAttribute('data-look')).toBe('brand')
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
    server.use(http.get(url('/api/audit-events'), () => paged([])))

    // A top-level screen: its heading names it, the trail only shows the shop.
    const crumbs = within(await screen.findByRole('navigation', { name: ar.shell.breadcrumb }))
    expect(crumbs.getByText('محل')).toBeTruthy()
    expect(crumbs.queryByText(ar.nav.audit)).toBeNull()
    expect(await screen.findByRole('heading', { level: 1, name: ar.nav.audit })).toBeTruthy()
  })

  it('switches to the light theme and back, and remembers it', async () => {
    signedIn()
    const { user } = app()

    await user.click(await screen.findByRole('button', { name: ar.shell.toLight }))

    expect(document.documentElement.classList.contains('light')).toBe(true)
    expect(JSON.parse(localStorage.getItem('optics.appearance')!)).toMatchObject({ mode: 'light' })

    await user.click(screen.getByRole('button', { name: ar.shell.toDark }))
    expect(document.documentElement.classList.contains('light')).toBe(false)
    expect(JSON.parse(localStorage.getItem('optics.appearance')!)).toMatchObject({ mode: 'dark' })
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
          meta: meta({ total: 1 }),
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
      [ar.nav.home, ar.nav.branches, ar.nav.roles, ar.nav.users, ar.nav.audit, ar.nav.profile, ar.nav.settings].sort(),
    )
    expect(sheet.getByRole('button', { name: ar.shell.toLight })).toBeTruthy()
    expect(sheet.getByRole('button', { name: ar.common.language })).toBeTruthy()
    expect(sheet.getByRole('button', { name: ar.auth.signOut })).toBeTruthy()
  })

  it('keeps the branch out of the header: it is the first thing in "more", and switches there', async () => {
    phone()
    signedIn()
    const { user } = app()

    const header = within(await screen.findByRole('banner'))
    expect(header.queryByRole('combobox', { name: ar.shell.branch })).toBeNull()
    expect(header.queryByText('المعادي')).toBeNull()

    await user.click(screen.getByRole('button', { name: ar.shell.more }))
    const sheet = within(await screen.findByRole('dialog'))
    const branch = sheet.getByRole('combobox', { name: ar.shell.branch })
    // Before the screens: the first control of the sheet.
    expect(
      branch.compareDocumentPosition(sheet.getAllByRole('link')[0]!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await user.click(branch)
    await user.click(await screen.findByRole('option', { name: 'مدينة نصر' }))

    await waitFor(() => expect(localStorage.getItem('optics.branch.u1')).toBe('b2'))
  })

  it('shows the one branch of a single-branch person in "more", not in the header', async () => {
    phone()
    signedIn(makeMe({ branches: [maadi] }))
    const { user } = app()

    const header = within(await screen.findByRole('banner'))
    expect(header.queryByText('المعادي')).toBeNull()
    await user.click(screen.getByRole('button', { name: ar.shell.more }))
    expect(within(await screen.findByRole('dialog')).getByText('المعادي')).toBeTruthy()
  })
})
