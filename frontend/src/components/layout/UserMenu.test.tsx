import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import i18n from '@/i18n'
import ar from '@/i18n/ar.json'
import en from '@/i18n/en.json'
import { maadi, makeMe, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

beforeEach(() => {
  signedIn(makeMe())
  server.use(http.get(url('/api/dashboard'), () => HttpResponse.json({ message: 'x' }, { status: 500 })))
})

const openMenu = async (user: ReturnType<typeof renderApp>['user']) => {
  await user.click(await screen.findByRole('button', { name: /منى/ }))
  return screen.findByRole('menu')
}

it('shows the shop and branch, and switches the theme without closing', async () => {
  const { user } = renderApp(<AppRoutes />, { route: '/' })
  const menu = await openMenu(user)
  expect(menu.textContent).toContain('محل')
  expect(menu.textContent).toContain(maadi.name)

  await user.click(within(menu).getByRole('menuitemradio', { name: ar.settings.mode.light }))
  await waitFor(() => expect(document.documentElement.classList.contains('light')).toBe(true))
  expect(screen.getByRole('menu')).toBeTruthy()
  expect(within(menu).getByRole('menuitemradio', { name: ar.settings.mode.light }).getAttribute('aria-checked')).toBe(
    'true',
  )
})

it('opens the shortcuts list from the menu', async () => {
  const { user } = renderApp(<AppRoutes />, { route: '/' })
  const menu = await openMenu(user)
  await user.click(within(menu).getByRole('menuitem', { name: new RegExp(ar.shortcuts.title) }))
  expect(await screen.findByRole('dialog', { name: ar.shortcuts.title })).toBeTruthy()
})

it('names a starter role in the UI language', async () => {
  await i18n.changeLanguage('en')
  const { user } = renderApp(<AppRoutes />, { route: '/' })
  await user.click(await screen.findByRole('button', { name: /منى/ }))
  expect((await screen.findByRole('menu')).textContent).toContain(en.roles.defaults.owner)
})

it('shows a renamed starter role as stored', async () => {
  signedIn(makeMe({ role: { id: 'r1', slug: 'owner', name: 'صاحب المحل' } }))
  const { user } = renderApp(<AppRoutes />, { route: '/' })
  expect((await openMenu(user)).textContent).toContain('صاحب المحل')
})
