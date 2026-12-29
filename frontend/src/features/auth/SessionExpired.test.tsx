import { waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

// The dialog's file does not come.
vi.mock('./SessionExpiredDialog', () => {
  throw new TypeError('Failed to fetch dynamically imported module')
})

describe('an ended session whose dialog cannot be fetched', () => {
  it('still gets the person to sign-in', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    signedIn()
    server.use(
      http.get(url('/api/dashboard'), () => HttpResponse.json({ message: 'Unauthenticated.' }, { status: 401 })),
    )
    const { router } = renderApp(<AppRoutes />)

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  })
})
