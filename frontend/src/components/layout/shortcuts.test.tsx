import { screen, waitFor } from '@testing-library/react'
import { http } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { makeMe, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const open = (route = '/') =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )
const path = () => screen.getByTestId('path').textContent

beforeEach(() => {
  server.use(
    http.get(url('/api/users'), () => paged([])),
    http.get(url('/api/roles'), () => paged([])),
    http.get(url('/api/branches'), () => paged([])),
    http.get(url('/api/audit-events'), () => paged([])),
    http.get(url('/api/dashboard'), () => new Response(null, { status: 404 })),
  )
})

describe('keyboard shortcuts', () => {
  it('opens the list of shortcuts on ?, showing only screens this person may open', async () => {
    signedIn(makeMe({ permissions: [] }))
    const { user } = open()
    await screen.findByRole('heading', { level: 1 })

    await user.keyboard('?')
    const dialog = await screen.findByRole('dialog', { name: ar.shortcuts.title })
    expect(dialog.textContent).toContain(ar.nav.settings)
    expect(dialog.textContent).not.toContain(ar.nav.users)
  })

  it('goes to a screen with g and a letter, and not to one this person may not open', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    const { user } = open()
    await screen.findByRole('heading', { level: 1 })

    await user.keyboard('gu')
    await waitFor(() => expect(path()).toBe('/users'))
    await user.keyboard('ga')
    expect(path()).toBe('/users')
    await user.keyboard('gs')
    await waitFor(() => expect(path()).toBe('/settings'))
  })

  it('focuses the search on /, opens the add form on n, and waits while typing', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    const { user } = open('/users')
    const search = await screen.findByRole('searchbox')

    await user.keyboard('/')
    expect(document.activeElement).toBe(search)
    await user.keyboard('gn')
    expect(path()).toBe('/users')
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(document.body)
    await user.keyboard('n')
    expect(await screen.findByRole('dialog', { name: ar.users.add })).toBeTruthy()
  })
})
