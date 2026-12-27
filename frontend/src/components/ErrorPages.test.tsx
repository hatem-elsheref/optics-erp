import { screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { makeMe, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'

import { ScreenBoundary } from './layout/ScreenBoundary'

afterEach(() => void vi.restoreAllMocks())

it('says plainly that an unknown address does not exist, inside the shell, with a way home', async () => {
  signedIn(makeMe())
  const { user } = renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route: '/no-such-page' },
  )
  expect(await screen.findByRole('heading', { level: 1, name: ar.errorPages.notFound.title })).toBeTruthy()
  expect(screen.getByRole('navigation', { name: ar.nav.label })).toBeTruthy()

  await user.click(screen.getByRole('link', { name: ar.errorPages.home }))
  expect(screen.getByTestId('path').textContent).toBe('/')
})

function Broken(): never {
  throw new Error('boom')
}

it('shows the offline page instead of the failure when the browser is offline', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  renderApp(
    <ScreenBoundary>
      <Broken />
    </ScreenBoundary>,
  )
  expect(screen.getByRole('heading', { name: ar.errorPages.offline.title })).toBeTruthy()
})
