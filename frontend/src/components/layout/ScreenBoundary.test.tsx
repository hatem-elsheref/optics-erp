import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { greeting } from '@/test/home'
import { signedIn } from '@/test/me'
import { renderApp } from '@/test/render'

// The chunk of a lazy screen that cannot be fetched: offline, or replaced by a new deploy.
vi.mock('@/features/branches/BranchesPage', () => {
  throw new Error('Failed to fetch dynamically imported module')
})

describe('a screen that fails to load', () => {
  it('keeps the shell, says so, offers a reload and lets the person go elsewhere', async () => {
    signedIn()
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = renderApp(<AppRoutes />, { route: '/branches' })

    expect(await screen.findByRole('heading', { level: 1, name: ar.errorPages.failed.title })).toBeTruthy()
    expect(document.body.textContent).not.toContain('dynamically imported')

    await user.click(screen.getByRole('button', { name: ar.common.reload }))
    expect(reload).toHaveBeenCalledOnce()

    await user.click(screen.getByRole('link', { name: ar.nav.home }))
    expect(await screen.findByRole('heading', { level: 1, name: greeting() })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: ar.errorPages.failed.title })).toBeNull()
    vi.restoreAllMocks()
  })
})
