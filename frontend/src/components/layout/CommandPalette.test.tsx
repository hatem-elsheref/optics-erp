import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { branchStore } from '@/lib/branchStore'
import { greeting } from '@/test/home'
import { makeMe, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'

const app = () =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
  )

async function openPalette(user: ReturnType<typeof app>['user']) {
  await screen.findByRole('heading', { level: 1, name: greeting() })
  await user.keyboard('{Control>}k{/Control}')
  return within(await screen.findByRole('dialog', { name: ar.command.title }))
}

describe('command palette', () => {
  it('opens on Ctrl+K and goes to a screen with the keyboard', async () => {
    signedIn()
    const { user } = app()
    const palette = await openPalette(user)

    await user.keyboard('النشاط')
    await waitFor(() => expect(palette.getAllByRole('option').map((o) => o.textContent)).toEqual([`${ar.nav.audit}GA`]))
    await user.keyboard('{Enter}')

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByTestId('path').textContent).toBe('/audit')
  })

  it('offers only the screens the person may open', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    const { user } = app()
    const palette = await openPalette(user)

    expect(palette.queryByRole('option', { name: ar.nav.audit })).toBeNull()
    expect(palette.queryByRole('option', { name: ar.nav.branches })).toBeNull()
    expect(palette.getByRole('option', { name: ar.nav.users })).toBeTruthy()
  })

  it('switches the branch and the theme', async () => {
    signedIn()
    const { user } = app()
    let palette = await openPalette(user)

    await user.click(palette.getByRole('option', { name: 'مدينة نصر' }))
    expect(branchStore.get()).toBe('b2')

    palette = await openPalette(user)
    await user.click(palette.getByRole('option', { name: ar.shell.toLight }))
    expect(document.documentElement.classList.contains('light')).toBe(true)
  })
})
