import { screen } from '@testing-library/react'
import { http } from 'msw'
import { describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { makeMe, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { paged } from '@/test/paged'
import { server, url } from '@/test/server'

const link = (name: string) => screen.queryByRole('link', { name })

describe('permissions', () => {
  it('hides a route and its link from someone without the permission', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    const { user } = renderApp(<AppRoutes />, { route: '/branches' })

    expect(await screen.findByText(ar.errorPages.forbidden.title)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: ar.nav.groups.management }))
    expect(screen.queryByRole('heading', { name: ar.nav.branches })).toBeNull()
    expect(link(ar.nav.branches)).toBeNull()
    // A staff manager reads the roles.
    expect(link(ar.nav.roles)).toBeTruthy()
    expect(link(ar.nav.audit)).toBeNull()
    expect(link(ar.nav.users)).toBeTruthy()
  })

  it.each([
    ['/branches', 'branches'],
    ['/roles', 'roles'],
    ['/users', 'users'],
    ['/audit', 'audit'],
    ['/profile', 'profile'],
  ] as const)('opens %s for someone who may', async (route, name) => {
    signedIn()
    server.use(http.get(url('/api/branches'), () => paged([])))
    server.use(http.get(url('/api/roles'), () => paged([])))
    renderApp(<AppRoutes />, { route })

    expect(await screen.findByRole('heading', { name: ar.nav[name] })).toBeTruthy()
    // The profile is reached from the user menu, not the sidebar.
    if (name !== 'profile') expect(link(ar.nav[name])?.getAttribute('aria-current')).toBe('page')
  })
})
