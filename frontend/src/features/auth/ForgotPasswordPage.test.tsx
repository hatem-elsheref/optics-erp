import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { csrf } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const app = () =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route: '/forgot-password' },
  )

/** Records each request's body; answers 202 `{data: null}`, as the API does for any account. */
function accepting() {
  const bodies: unknown[] = []
  server.use(
    http.post(url('/api/auth/password-requests'), async ({ request }) => {
      bodies.push(await request.json())
      return HttpResponse.json({ data: null }, { status: 202 })
    }),
  )
  return bodies
}

async function ask(user: ReturnType<typeof app>['user'], login: string) {
  const field = await screen.findByLabelText(ar.auth.login)
  await waitFor(() => expect(document.activeElement).toBe(field))
  await user.keyboard(`${login}{Enter}`)
}

describe('forgot password', () => {
  beforeEach(() => void server.use(csrf()))

  it('explains that the shop manager resets it, with a placeholder and the focus in the field', async () => {
    app()

    expect(await screen.findByRole('heading', { level: 1, name: ar.forgot.title })).toBeTruthy()
    expect(screen.getByText(ar.forgot.how)).toBeTruthy()
    const field = screen.getByLabelText<HTMLInputElement>(ar.auth.login)
    expect(field.placeholder).toBe(ar.placeholders.login)
    await waitFor(() => expect(document.activeElement).toBe(field))
  })

  it('sends the request and says what happens next', async () => {
    const bodies = accepting()
    const { user } = app()

    await ask(user, '01012345678')

    expect(await screen.findByRole('heading', { level: 1, name: ar.forgot.sentTitle })).toBeTruthy()
    expect(bodies).toEqual([{ login: '01012345678' }])
    expect(screen.getByText(ar.forgot.sentBody)).toBeTruthy()
    expect(screen.getByText('01012345678')).toBeTruthy()
    for (const step of [ar.forgot.step1, ar.forgot.step2, ar.forgot.step3]) expect(screen.getByText(step)).toBeTruthy()
    // Asking again waits a minute.
    const resend = screen.getByRole('button', { name: new RegExp(ar.forgot.resendIn) })
    expect(resend.getAttribute('aria-disabled')).toBe('true')
    await user.click(resend)
    expect(bodies).toHaveLength(1)
  })

  it('says the same thing for any account, so nobody learns which exist', async () => {
    accepting()
    const first = app()
    await ask(first.user, 'nobody-here')
    await screen.findByRole('heading', { level: 1, name: ar.forgot.sentTitle })
    const unknown = document.querySelector('main')!.textContent!.replace('nobody-here', '')
    first.unmount()

    const second = app()
    await ask(second.user, 'hany')
    await screen.findByRole('heading', { level: 1, name: ar.forgot.sentTitle })
    expect(document.querySelector('main')!.textContent!.replace('hany', '')).toBe(unknown)
  })

  it('asks for the login without sending anything', async () => {
    const bodies = accepting()
    const { user } = app()

    await user.click(await screen.findByRole('button', { name: ar.forgot.send }))

    expect(await screen.findByText(ar.errors.login_required)).toBeTruthy()
    expect(bodies).toEqual([])
  })

  it('counts down the wait after too many requests', async () => {
    server.use(
      http.post(url('/api/auth/password-requests'), () =>
        HttpResponse.json(
          { message: 'slow', errors: { request: [{ code: 'too_many_requests', params: {} }] } },
          { status: 429, headers: { 'Retry-After': '75' } },
        ),
      ),
    )
    const { user } = app()

    await ask(user, 'hany')

    const notice = await screen.findByRole('alert')
    expect(notice.textContent).toContain(ar.forgot.throttled)
    expect(notice.textContent).toMatch(/1:1[45]/)
    expect(screen.getByRole('button', { name: ar.forgot.send }).hasAttribute('disabled')).toBe(true)
  })

  it('says when the shop is suspended', async () => {
    server.use(
      http.post(url('/api/auth/password-requests'), () =>
        HttpResponse.json(
          { message: 'x', errors: { tenant: [{ code: 'tenant_suspended', params: {} }] } },
          { status: 402 },
        ),
      ),
    )
    const { user } = app()

    await ask(user, 'hany')

    expect(within(await screen.findByRole('alert')).getByText(ar.errors.tenant_suspended)).toBeTruthy()
  })

  it('holds the button while it sends, and goes back to sign-in', async () => {
    server.use(http.post(url('/api/auth/password-requests'), () => delay('infinite')))
    const { user } = app()

    await ask(user, 'hany')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: ar.forgot.send }).hasAttribute('disabled')).toBe(true),
    )

    await user.click(screen.getByRole('link', { name: ar.forgot.back }))
    expect(await screen.findByRole('heading', { level: 1, name: ar.auth.welcome })).toBeTruthy()
    expect(screen.getByTestId('path').textContent).toBe('/login')
  })
})
