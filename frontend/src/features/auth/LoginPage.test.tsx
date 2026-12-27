import { act, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { queryKeys } from '@/api/queryKeys'
import { AppRoutes } from '@/AppRoutes'
import i18n from '@/i18n'
import ar from '@/i18n/ar.json'
import { branchStore } from '@/lib/branchStore'
import { greeting } from '@/test/home'
import { csrf, makeMe, signedIn, unauthenticated } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const app = (route: string | { pathname: string; state: unknown }) =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )

const path = () => screen.getByTestId('path').textContent

function refuse(code: string, status = 422, params: Record<string, unknown> = {}) {
  server.use(
    http.post(url('/api/auth/login'), () =>
      HttpResponse.json({ message: 'no', errors: { login: [{ code, params }] } }, { status }),
    ),
  )
}

/** Fills the form with the keyboard only. The login field has the focus to begin with. */
async function signIn(user: ReturnType<typeof app>['user'], login = '01012345678') {
  const field = await screen.findByLabelText(ar.auth.login)
  await waitFor(() => expect(document.activeElement).toBe(field))
  await user.keyboard(`${login}{Tab}secret123{Enter}`)
}

describe('signing in', () => {
  beforeEach(() => void server.use(csrf()))

  it('shows the form beside what the product does, with no invented figures', async () => {
    app('/login')

    expect(await screen.findByRole('heading', { level: 1, name: ar.auth.welcome })).toBeTruthy()
    expect(screen.getByLabelText(ar.auth.login)).toBeTruthy()
    expect(screen.getByLabelText(ar.auth.password)).toBeTruthy()
    for (const line of [ar.auth.capBranches, ar.auth.capRoles, ar.auth.capAudit]) {
      expect(screen.getByText(line)).toBeTruthy()
    }
    // Language and theme are in reach before signing in (the phone band and the desktop corner).
    expect(screen.getAllByRole('button', { name: ar.shell.toLight }).length).toBeGreaterThan(0)
  })

  it('switches to English and to the light theme before signing in', async () => {
    const { user } = app('/login')

    await user.click((await screen.findAllByRole('button', { name: ar.shell.toLight }))[0]!)
    expect(document.documentElement.classList.contains('light')).toBe(true)

    await user.click(screen.getAllByRole('button', { name: ar.common.language })[0]!)
    await waitFor(() => expect(document.documentElement.dir).toBe('ltr'))
  })

  it('signs in by phone with the keyboard and lands on the home page', async () => {
    let body: unknown
    server.use(
      http.post(url('/api/auth/login'), async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: makeMe() })
      }),
    )
    const { user, client } = app('/login')

    await signIn(user)

    expect(await screen.findByRole('heading', { level: 1, name: greeting() })).toBeTruthy()
    expect(path()).toBe('/')
    expect(body).toEqual({ login: '01012345678', password: 'secret123', remember: false })
    expect(client.getQueryData(queryKeys.auth.me())).toMatchObject({ id: 'u1' })
    expect(branchStore.get()).toBe('b1')
  })

  it('asks to be remembered when the switch is on', async () => {
    let body: unknown
    server.use(
      http.post(url('/api/auth/login'), async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: makeMe() })
      }),
    )
    const { user } = app('/login')

    await user.click(await screen.findByRole('switch', { name: ar.auth.remember }))
    await user.click(screen.getByLabelText(ar.auth.login))
    await signIn(user)

    await waitFor(() => expect(body).toEqual({ login: '01012345678', password: 'secret123', remember: true }))
  })

  it('returns to the page that asked for a sign-in', async () => {
    server.use(
      http.get(url('/api/auth/me'), unauthenticated),
      http.post(url('/api/auth/login'), () => HttpResponse.json({ data: makeMe() })),
    )
    const { user } = app('/users')

    await signIn(user)

    expect(await screen.findByRole('heading', { name: ar.nav.users })).toBeTruthy()
    expect(path()).toBe('/users')
  })

  it.each(['//evil.test/x', '/\\\\evil.test', '\\\\\\\\evil.test', 'https://evil.test'])(
    'goes home rather than to %s',
    async (from) => {
      server.use(http.post(url('/api/auth/login'), () => HttpResponse.json({ data: makeMe() })))
      const { user } = app({ pathname: '/login', state: { from } })

      await signIn(user)

      expect(await screen.findByRole('heading', { level: 1, name: greeting() })).toBeTruthy()
      expect(path()).toBe('/')
    },
  )

  it('takes the language of the person who signed in', async () => {
    server.use(http.post(url('/api/auth/login'), () => HttpResponse.json({ data: makeMe({ locale: 'en' }) })))
    const { user } = app('/login')

    await signIn(user)

    await waitFor(() => expect(i18n.language).toBe('en'))
  })

  it('shows wrong credentials under the login field', async () => {
    refuse('invalid_credentials')
    const { user } = app('/login')

    await signIn(user)

    const message = await screen.findByText(ar.errors.invalid_credentials)
    const field = screen.getByLabelText(ar.auth.login)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(field.getAttribute('aria-describedby')).toBe(message.id)
    expect(path()).toBe('/login')
  })

  it('counts the wait down after too many attempts and holds the button meanwhile', async () => {
    refuse('too_many_attempts', 429, { seconds: 45 })
    const { user } = app('/login')

    await signIn(user)

    const notice = await screen.findByRole('alert')
    expect(notice.textContent).toContain(ar.auth.throttled)
    expect(notice.textContent).toContain(ar.auth.tryIn)
    expect(notice.textContent).toMatch(/0:4[45]/)
    expect(screen.getByRole('button', { name: ar.auth.signIn }).hasAttribute('disabled')).toBe(true)
  })

  it('says a switched-off account is switched off, above the form', async () => {
    refuse('account_inactive', 403)
    const { user } = app('/login')

    await signIn(user)

    const notice = await screen.findByRole('alert')
    expect(within(notice).getByText(ar.errors.account_inactive)).toBeTruthy()
    expect(within(notice).getByText(ar.auth.inactiveHint)).toBeTruthy()
    expect(screen.getByLabelText(ar.auth.login).getAttribute('aria-invalid')).toBe('false')
  })

  it('goes to "forgot password" with what was typed', async () => {
    const { user } = app('/login')

    await user.type(await screen.findByLabelText(ar.auth.login), 'hany')
    await user.click(screen.getByRole('link', { name: ar.auth.forgot }))

    expect(await screen.findByRole('heading', { level: 1, name: ar.forgot.title })).toBeTruthy()
    expect(path()).toBe('/forgot-password')
    expect(screen.getByLabelText<HTMLInputElement>(ar.auth.login).value).toBe('hany')
  })

  it('sends someone with a temporary password to choose their own first', async () => {
    server.use(
      http.post(url('/api/auth/login'), () => HttpResponse.json({ data: makeMe({ must_change_password: true }) })),
    )
    const { user } = app('/login')

    await signIn(user)

    expect(await screen.findByRole('heading', { level: 1, name: ar.choose.title })).toBeTruthy()
    expect(path()).toBe('/change-password')
  })

  it('disables the button while it waits', async () => {
    server.use(http.post(url('/api/auth/login'), () => delay('infinite')))
    const { user } = app('/login')

    await signIn(user)

    const button = screen.getByRole('button', { name: ar.auth.signIn })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(true))
  })

  it('asks for both fields without sending anything', async () => {
    const { user } = app('/login')

    await user.click(screen.getByRole('button', { name: ar.auth.signIn }))

    expect(await screen.findAllByText(ar.errors.required)).toHaveLength(2)
  })
})

describe('leaving', () => {
  beforeEach(() => void server.use(csrf()))

  async function leftTheApp(client: ReturnType<typeof app>['client']) {
    await waitFor(() => expect(path()).toBe('/login'))
    expect(client.getQueryData(queryKeys.auth.me())).toBeUndefined()
    expect(branchStore.get()).toBeNull()
  }

  it('signs out from the user menu', async () => {
    signedIn()
    let loggedOut = false
    server.use(
      http.post(url('/api/auth/logout'), () => {
        loggedOut = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, client } = app('/')

    await user.click(await screen.findByRole('button', { name: /منى/ }))
    await user.click(await screen.findByRole('menuitem', { name: ar.auth.signOut }))

    await leftTheApp(client)
    expect(loggedOut).toBe(true)
  })

  it.each([
    ['works', () => new HttpResponse(null, { status: 204 })],
    ['finds the session already gone', unauthenticated],
  ])('keeps no page for the next person when sign-out %s', async (_, answer) => {
    signedIn()
    server.use(http.post(url('/api/auth/logout'), answer))
    const { user, client } = app('/profile')

    await user.click(await screen.findByRole('button', { name: /منى/ }))
    await user.click(await screen.findByRole('menuitem', { name: ar.auth.signOut }))
    await leftTheApp(client)

    server.use(http.post(url('/api/auth/login'), () => HttpResponse.json({ data: makeMe({ id: 'u2' }) })))
    await signIn(user)

    expect(await screen.findByRole('heading', { level: 1, name: greeting() })).toBeTruthy()
    expect(path()).toBe('/')
  })

  it('says calmly that the session has ended, then signs in again back to the same page', async () => {
    signedIn()
    server.use(http.put(url('/api/auth/preferences'), unauthenticated))
    const { user, client } = app('/profile?tab=security')

    await screen.findByRole('heading', { level: 1 })
    // The header's language switch (the profile has its own too).
    await user.click(screen.getAllByRole('button', { name: ar.common.language })[0]!)
    // (The switch may already have turned the page to English: the dialog is found by its role.)
    const dialog = await screen.findByRole('alertdialog')
    // The page stays behind it.
    expect(path()).toBe('/profile')

    await user.click(within(dialog).getByRole('button'))
    await leftTheApp(client)

    await act(() => i18n.changeLanguage('ar'))
    server.use(http.post(url('/api/auth/login'), () => HttpResponse.json({ data: makeMe() })))
    await signIn(user)
    await waitFor(() => expect(path()).toBe('/profile'))
    expect(screen.getByTestId('path').dataset.search).toBe('?tab=security')
  })
})
