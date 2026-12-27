import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { queryKeys } from '@/api/queryKeys'
import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import type { Me } from '@/lib/session'
import { greeting } from '@/test/home'
import { csrf, makeMe, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const app = (route: string) =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )

const path = () => screen.getByTestId('path').textContent
const held = makeMe({ must_change_password: true })

const passwordRequired = () =>
  HttpResponse.json(
    { message: 'x', errors: { auth: [{ code: 'password_change_required', params: {} }] } },
    { status: 403 },
  )

/** The rule line by its words: met or not, as a screen reader hears it. */
const rule = (words: string) => screen.getByText(words).closest('li')!
const met = (words: string) => !rule(words).textContent!.includes(ar.password.notMet)

async function fill(user: ReturnType<typeof app>['user'], current: string, next: string, confirm = next) {
  await user.type(await screen.findByLabelText(ar.choose.current), current)
  await user.type(screen.getByLabelText(ar.profile.newPassword), next)
  await user.type(screen.getByLabelText(ar.profile.confirmPassword), confirm)
}

describe('choosing one’s own password', () => {
  beforeEach(() => void server.use(csrf()))

  it('holds an account with a temporary password on this page, whatever was asked for', async () => {
    signedIn(held)
    app('/users')

    expect(await screen.findByRole('heading', { level: 1, name: ar.choose.title })).toBeTruthy()
    expect(path()).toBe('/change-password')
    // No shell: no menu to go anywhere else, but signing out is there.
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.getAllByRole('button', { name: ar.auth.signOut }).length).toBeGreaterThan(0)
    for (const field of [ar.choose.current, ar.profile.newPassword, ar.profile.confirmPassword]) {
      expect(screen.getByLabelText<HTMLInputElement>(field).placeholder).not.toBe('')
    }
  })

  it('goes there when the server answers 403 password_change_required', async () => {
    signedIn()
    server.use(http.get(url('/api/dashboard'), passwordRequired))
    app('/')

    expect(await screen.findByRole('heading', { level: 1, name: ar.choose.title })).toBeTruthy()
    expect(path()).toBe('/change-password')
  })

  it('sends someone without a temporary password back into the app', async () => {
    signedIn()
    app('/change-password')

    expect(await screen.findByRole('heading', { level: 1, name: greeting() })).toBeTruthy()
    expect(path()).toBe('/')
  })

  it('ticks the rules live as the password is typed', async () => {
    signedIn(held)
    const { user } = app('/change-password')

    await user.type(await screen.findByLabelText(ar.choose.current), 'Temp-1234')
    expect(met(ar.password.rule.min)).toBe(false)

    // The person's own mobile, in its local form.
    await user.type(screen.getByLabelText(ar.profile.newPassword), '01012345678')
    expect(met(ar.password.rule.min)).toBe(true)
    expect(met(ar.password.rule.notLogin)).toBe(false)

    await user.clear(screen.getByLabelText(ar.profile.newPassword))
    await user.type(screen.getByLabelText(ar.profile.newPassword), 'Temp-1234')
    expect(met(ar.password.rule.notLogin)).toBe(true)
    expect(met(ar.password.rule.different)).toBe(false)

    await user.type(screen.getByLabelText(ar.profile.newPassword), 'x')
    expect(met(ar.password.rule.different)).toBe(true)
    expect(met(ar.password.rule.match)).toBe(false)
    await user.type(screen.getByLabelText(ar.profile.confirmPassword), 'Temp-1234x')
    expect(met(ar.password.rule.match)).toBe(true)
  })

  it('refuses the mobile number, in any form, before sending', async () => {
    signedIn(held)
    let sent = false
    server.use(
      http.put(url('/api/auth/password'), () => {
        sent = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user } = app('/change-password')

    await fill(user, 'Temp-1234', '+20 101-234-5678')
    await user.click(screen.getByRole('button', { name: ar.choose.submit }))

    expect(await screen.findByText(ar.errors.password_like_login)).toBeTruthy()
    expect(sent).toBe(false)
  })

  it('saves, clears the flag and goes on to the page that was asked for', async () => {
    signedIn(held)
    let body: unknown
    server.use(
      http.put(url('/api/auth/password'), async ({ request }) => {
        body = await request.json()
        return new HttpResponse(null, { status: 204 })
      }),
      http.get(url('/api/roles'), () => paged([])),
      http.get(url('/api/branches'), () => paged([])),
      http.get(url('/api/users'), () => paged([])),
    )
    const { user, client } = app('/users')

    await fill(user, 'Temp-1234', 'my-own-pass')
    await user.click(screen.getByRole('button', { name: ar.choose.submit }))

    expect(await screen.findByText(ar.choose.done)).toBeTruthy()
    await waitFor(() => expect(path()).toBe('/users'))
    expect(body).toEqual({
      current_password: 'Temp-1234',
      password: 'my-own-pass',
      password_confirmation: 'my-own-pass',
    })
    expect(client.getQueryData<Me>(queryKeys.auth.me())?.must_change_password).toBe(false)
  })

  it('shows the server’s refusals under their fields', async () => {
    signedIn(held)
    server.use(
      http.put(url('/api/auth/password'), () =>
        HttpResponse.json(
          { message: 'no', errors: { current_password: [{ code: 'current_password', params: {} }] } },
          { status: 422 },
        ),
      ),
    )
    const { user } = app('/change-password')

    await fill(user, 'wrong-one', 'my-own-pass')
    await user.click(screen.getByRole('button', { name: ar.choose.submit }))

    const message = await screen.findByText(ar.errors.current_password)
    expect(screen.getByLabelText(ar.choose.current).getAttribute('aria-describedby')).toContain(message.id)
    expect(within(document.body).queryByRole('heading', { name: greeting() })).toBeNull()
  })
})
