import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import en from '@/i18n/en.json'
import { csrf, makeMe, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const open = () => renderApp(<AppRoutes />, { route: '/profile' })
const field = (name: string) => screen.findByLabelText<HTMLInputElement>(name)

/** Collects the body of each write to `path`, and answers with `answer`. */
function writes(path: string, answer: () => Response) {
  const bodies: unknown[] = []
  server.use(
    http.put(url(path), async ({ request }) => {
      bodies.push(await request.json())
      return answer()
    }),
  )
  return bodies
}

async function changePassword(current: string, next: string, again = next) {
  const view = open()
  await view.user.type(await field(ar.profile.currentPassword), current)
  await view.user.type(await field(ar.profile.newPassword), next)
  await view.user.type(await field(ar.profile.confirmPassword), again)
  await view.user.click(screen.getByRole('button', { name: ar.profile.changePassword }))
  return view
}

beforeEach(() => {
  // No permission at all: the screen is everybody's.
  signedIn(makeMe({ permissions: [] }))
  server.use(csrf())
})

describe('own password', () => {
  it('is changed, says other devices are signed out, and empties the form', async () => {
    const bodies = writes('/api/auth/password', () => new HttpResponse(null, { status: 204 }))
    await changePassword('old-secret', 'new-secret')

    expect(await screen.findByText(ar.profile.passwordChanged)).toBeTruthy()
    expect(bodies).toEqual([
      { current_password: 'old-secret', password: 'new-secret', password_confirmation: 'new-secret' },
    ])
    await waitFor(async () => expect((await field(ar.profile.currentPassword)).value).toBe(''))
  })

  it('shows a wrong current password on its field', async () => {
    writes('/api/auth/password', () =>
      HttpResponse.json(
        { message: 'no', errors: { current_password: [{ code: 'current_password', params: {} }] } },
        { status: 422 },
      ),
    )
    await changePassword('wrong', 'new-secret')

    expect(await screen.findByText(ar.errors.current_password)).toBeTruthy()
    expect((await field(ar.profile.currentPassword)).getAttribute('aria-invalid')).toBe('true')
  })

  it('checks the length and the confirmation before sending', async () => {
    await changePassword('old-secret', 'short', 'shorter')

    expect(await screen.findByText(ar.errors.min.replace('{{min}}', '8'))).toBeTruthy()
    expect(screen.getByText(ar.errors.confirmed)).toBeTruthy()
  })
})

describe('language', () => {
  it('switches to English, left to right, and saves it', async () => {
    const bodies = writes('/api/auth/preferences', () => HttpResponse.json({ data: makeMe({ locale: 'en' }) }))
    const view = open()
    const english = await screen.findByRole('button', { name: ar.profile.english, pressed: false })

    await view.user.click(english)

    expect(await screen.findByRole('heading', { level: 1, name: en.nav.profile })).toBeTruthy()
    expect(document.documentElement.dir).toBe('ltr')
    await waitFor(() => expect(bodies).toEqual([{ locale: 'en' }]))
    // The one already chosen does nothing.
    await view.user.click(screen.getByRole('button', { name: en.profile.english, pressed: true }))
    expect(bodies).toHaveLength(1)
  })
})

describe('account and theme', () => {
  it('shows who is signed in', async () => {
    open()

    expect(await screen.findByRole('region', { name: ar.profile.account })).toBeTruthy()
    expect(screen.getAllByText('منى').length).toBeGreaterThan(0)
    expect(screen.getByText('+201012345678')).toBeTruthy()
  })

  it('switches to the light theme and keeps it on this browser', async () => {
    const view = open()

    await view.user.click(await screen.findByRole('button', { name: ar.profile.light, pressed: false }))

    expect(document.documentElement.classList.contains('light')).toBe(true)
    expect(JSON.parse(localStorage.getItem('optics.appearance')!)).toMatchObject({ mode: 'light' })
    expect(screen.getByRole('button', { name: ar.profile.light, pressed: true })).toBeTruthy()
  })
})
