import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { getAppearance, setAppearance } from '@/lib/appearance'
import { csrf, makeMe, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const open = (route = '/settings') =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )
const root = document.documentElement
const group = (name: string) => screen.findByRole('radiogroup', { name })

beforeEach(() => {
  // Nobody needs a permission for their own device.
  signedIn(makeMe({ permissions: [] }))
  server.use(csrf())
})

describe('settings', () => {
  it('is in the sidebar, and opens on the appearance section', async () => {
    const { user } = open('/')
    const nav = within(await screen.findByRole('navigation', { name: ar.nav.label }))
    await user.click(nav.getByRole('link', { name: ar.nav.settings }))

    expect(await screen.findByRole('heading', { level: 1, name: ar.settings.title })).toBeTruthy()
    expect(await group(ar.settings.mode.title)).toBeTruthy()
    const sections = within(screen.getByRole('navigation', { name: ar.settings.sections }))
    expect(sections.getByRole('link', { name: ar.settings.nav.appearance }).getAttribute('aria-current')).toBe('page')
  })

  it('switches the mode and theme at once, from the keyboard too', async () => {
    const { user } = open()

    const modes = within(await group(ar.settings.mode.title))
    await user.click(modes.getByRole('radio', { name: ar.settings.mode.light }))
    expect(root.classList.contains('light')).toBe(true)
    expect(modes.getByRole('radio', { name: ar.settings.mode.light }).getAttribute('aria-checked')).toBe('true')

    const themes = within(await group(ar.settings.theme.title))
    await user.click(themes.getByRole('radio', { name: ar.settings.theme.indigo }))
    expect(document.getElementById('accent-css')?.textContent).toContain('#4338ca')

    // Arrow keys move through a radio group and choose (RTL: left is the next one).
    await user.keyboard('{ArrowLeft}')
    await waitFor(() => expect(getAppearance().theme).toBe('violet'))
    expect(document.getElementById('accent-css')?.textContent).toContain('#6d28d9')
  })

  it('switches the font, Tajawal by default', async () => {
    const { user } = open()

    const fonts = within(await group(ar.settings.font.title))
    expect(fonts.getByRole('radio', { name: ar.settings.font.tajawal }).getAttribute('aria-checked')).toBe('true')
    await user.click(fonts.getByRole('radio', { name: ar.settings.font.cairo }))

    expect(root.dataset.font).toBe('cairo')
    expect(getAppearance().font).toBe('cairo')
  })

  it('takes a colour of your own and keeps it readable', async () => {
    const { user } = open()

    const themes = within(await group(ar.settings.theme.title))
    await user.click(themes.getByRole('radio', { name: ar.settings.theme.custom }))
    const code = screen.getByLabelText(ar.settings.theme.hex)
    await user.clear(code)
    await user.type(code, 'ffff00')

    expect(getAppearance().theme).toBe('#ffff00')
    expect(document.getElementById('accent-css')?.textContent).toMatch(/html:root\.light\{--primary:#[0-9a-f]{6}/)
  })

  it('sets the sidebar style and width, and the shell follows', async () => {
    const { user } = open('/settings/sidebar')

    await user.click(
      within(await group(ar.settings.sideLook.title)).getByRole('radio', { name: ar.settings.sideLook.tint }),
    )
    expect(document.querySelector('aside .side')?.getAttribute('data-look')).toBe('tint')

    const widths = within(await group(ar.settings.sideMode.title))
    await user.click(widths.getByRole('radio', { name: ar.settings.sideMode.rail }))
    expect(document.querySelector('aside')?.dataset.sideMode).toBe('rail')

    // The fold button and the setting are one: unfolding shows "normal" here.
    await user.click(screen.getByRole('button', { name: ar.shell.expand }))
    expect(widths.getByRole('radio', { name: ar.settings.sideMode.normal }).getAttribute('aria-checked')).toBe('true')

    await user.click(widths.getByRole('radio', { name: ar.settings.sideMode.hover }))
    expect(document.querySelector('aside')?.dataset.sideMode).toBe('hover')
  })

  it('sets density and text size on <html>', async () => {
    const { user } = open('/settings/display')

    await user.click(
      within(await group(ar.settings.density.title)).getByRole('radio', { name: ar.settings.density.compact }),
    )
    expect(root.dataset.density).toBe('compact')

    await user.click(within(await group(ar.settings.text.title)).getByRole('radio', { name: ar.settings.text.s125 }))
    expect(root.style.getPropertyValue('--text-scale')).toBe('1.25')
  })

  it('switches the table style, zebra for the classic style only, and the sticky header', async () => {
    const { user } = open()
    const styles = within(await group(ar.settings.table.title))
    const zebra = () => screen.getByRole('switch', { name: new RegExp(ar.settings.table.zebra) })

    await user.click(zebra())
    expect(root.hasAttribute('data-zebra')).toBe(true)

    await user.click(styles.getByRole('radio', { name: ar.settings.table.floating }))
    expect(root.dataset.table).toBe('floating')
    expect(root.hasAttribute('data-zebra')).toBe(false)
    expect(zebra().hasAttribute('disabled')).toBe(true)

    await user.click(screen.getByRole('switch', { name: new RegExp(ar.settings.table.sticky) }))
    expect(getAppearance()).toMatchObject({ tableStyle: 'floating', tableZebra: true, tableSticky: false })
  })

  it('restores the defaults', async () => {
    setAppearance({ mode: 'light', theme: 'rose', sideLook: 'dark', sideMode: 'rail', density: 'compact' })
    setAppearance({ tableStyle: 'floating', tableZebra: true, tableSticky: false })
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.settings.restore }))

    expect(getAppearance()).toMatchObject({ mode: 'dark', theme: 'teal', sideLook: 'default', sideMode: 'normal' })
    expect(getAppearance()).toMatchObject({ tableStyle: 'classic', tableZebra: false, tableSticky: true })
    expect(root.dataset.table).toBe('classic')
    expect(root.classList.contains('light')).toBe(false)
    expect(await screen.findByText(ar.settings.restored)).toBeTruthy()
  })

  it('changes the language on the account', async () => {
    let body: unknown
    server.use(
      http.put(url('/api/auth/preferences'), async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: makeMe({ locale: 'en', permissions: [] }) })
      }),
    )
    const { user } = open('/settings/language')

    await user.click(within(await group(ar.settings.language.title)).getByRole('radio', { name: 'English' }))

    await waitFor(() => expect(root.lang).toBe('en'))
    expect(body).toEqual({ locale: 'en' })
  })

  it('sends an unknown section back to the start, and links the account to the profile', async () => {
    const { user } = open('/settings/nope')

    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/settings'))
    await user.click(screen.getByRole('link', { name: ar.settings.nav.account }))
    await user.click(await screen.findByRole('link', { name: ar.settings.account.open }))
    expect(screen.getByTestId('path').textContent).toBe('/profile')
  })
})

describe('settings on a phone', () => {
  afterEach(() => vi.restoreAllMocks())

  it('lists the sections first, then opens one on its own with a way back', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (media) =>
        ({
          matches: false,
          media,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    )
    const { user } = open()

    const list = within(await screen.findByRole('navigation', { name: ar.settings.sections }))
    expect(screen.queryByRole('radiogroup')).toBeNull()
    await user.click(list.getByRole('link', { name: new RegExp(ar.settings.nav.sidebar) }))

    expect(await group(ar.settings.sideLook.title)).toBeTruthy()
    const crumbs = within(screen.getByRole('navigation', { name: ar.shell.breadcrumb }))
    expect(crumbs.getByText(ar.settings.nav.sidebar).closest('li')?.getAttribute('aria-current')).toBe('page')
    await user.click(crumbs.getByRole('link', { name: ar.nav.settings }))
    expect(screen.getByTestId('path').textContent).toBe('/settings')
  })
})
