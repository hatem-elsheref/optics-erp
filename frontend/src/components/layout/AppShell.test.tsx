import { useMutation } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import { AppRoutes } from '@/AppRoutes'
import { RequireAuth } from '@/features/auth/RequireAuth'
import ar from '@/i18n/ar.json'
import { greeting } from '@/test/home'
import { csrf, makeMe, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

import { AppShell } from './AppShell'

const suspended = () =>
  HttpResponse.json({ message: 'no', errors: { tenant: [{ code: 'tenant_suspended' }] } }, { status: 402 })

describe('app shell', () => {
  beforeEach(() => void server.use(csrf()))

  it('switches the language, the direction and the saved preference', async () => {
    signedIn()
    let body: unknown
    server.use(
      http.put(url('/api/auth/preferences'), async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: makeMe({ locale: 'en' }) })
      }),
    )
    const { user } = renderApp(<AppRoutes />)

    await user.click(await screen.findByRole('button', { name: ar.common.language }))

    expect(await screen.findByRole('heading', { level: 1, name: greeting('en') })).toBeTruthy()
    expect(document.documentElement.dir).toBe('ltr')
    await waitFor(() => expect(body).toEqual({ locale: 'en' }))
  })

  it('does not bring a person back when their preference is saved after they left', async () => {
    signedIn()
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    let answered = false
    server.use(
      http.put(url('/api/auth/preferences'), async () => {
        await held
        answered = true
        return HttpResponse.json({ data: makeMe({ locale: 'en' }) })
      }),
    )
    const { user, client } = renderApp(<AppRoutes />)
    await user.click(await screen.findByRole('button', { name: ar.common.language }))
    await screen.findByRole('heading', { level: 1, name: greeting('en') })

    client.removeQueries({ queryKey: queryKeys.auth.me() })
    answer()

    await waitFor(() => expect(answered).toBe(true))
    await waitFor(() => expect(client.isMutating()).toBe(0))
    expect(client.getQueryData(queryKeys.auth.me())).toBeUndefined()
  })

  it('shows a read-only notice for a suspended shop', async () => {
    signedIn(makeMe({ tenant: { ...makeMe().tenant, status: 'suspended' } }))
    renderApp(<AppRoutes />)

    expect(await screen.findByText(ar.errors.tenant_suspended)).toBeTruthy()
  })

  it('shows the notice for a trial that has ended', async () => {
    signedIn(makeMe({ tenant: { ...makeMe().tenant, status: 'trial', trial_ends_at: '2020-01-01T00:00:00+00:00' } }))
    renderApp(<AppRoutes />)

    expect(await screen.findByText(ar.errors.tenant_suspended)).toBeTruthy()
  })

  it('shows the notice after a refused write and stays signed in', async () => {
    signedIn()
    server.use(http.post(url('/api/branches'), suspended))
    function Write() {
      const write = useMutation({
        mutationFn: () => apiJson('/api/branches', { body: {} }),
        meta: { handlesError: true },
      })
      return <button onClick={() => write.mutate()}>write</button>
    }
    const { user } = renderApp(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<Write />} />
          </Route>
        </Route>
      </Routes>,
    )
    await screen.findByRole('button', { name: 'write' })
    expect(screen.queryByText(ar.errors.tenant_suspended)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'write' }))

    expect(await screen.findByText(ar.errors.tenant_suspended)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'write' })).toBeTruthy()
  })

  it('offers a retry when the server cannot be reached', async () => {
    let down = true
    server.use(
      http.get(url('/api/auth/me'), () => (down ? HttpResponse.error() : HttpResponse.json({ data: makeMe() }))),
    )
    const { user } = renderApp(<AppRoutes />)
    expect(await screen.findByText(ar.errors.network)).toBeTruthy()

    down = false
    await user.click(screen.getByRole('button', { name: ar.common.retry }))

    expect(await screen.findByRole('heading', { level: 1, name: greeting() })).toBeTruthy()
  })
})
