import { screen, waitFor } from '@testing-library/react'
import { http } from 'msw'
import { expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { makeMe, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

import { documentTitle } from './documentTitle'

it('puts the page first, then the shop, then the app', () => {
  expect(documentTitle('نظّارة', 'المستخدمون', 'محل')).toBe('المستخدمون · محل · نظّارة')
  expect(documentTitle('Nazzara', null, '')).toBe('Nazzara')
})

it('names the tab after the screen in front', async () => {
  signedIn(makeMe())
  server.use(http.get(url('/api/branches'), () => paged([])))
  renderApp(<AppRoutes />, { route: '/branches' })
  await screen.findByRole('heading', { level: 1, name: ar.nav.branches })
  await waitFor(() => expect(document.title).toBe(`${ar.nav.branches} · محل · ${ar.app.name}`))
})
