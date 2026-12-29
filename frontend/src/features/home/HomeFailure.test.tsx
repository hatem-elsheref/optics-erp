import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

// The default layout, broken.
vi.mock('./layouts/Brief/BriefLayout', () => ({
  BriefLayout: () => null,
  BriefSkeleton: () => {
    throw new Error('a bug in the layout')
  },
}))

describe('a home layout that throws', () => {
  it('shows the failure page, not a blank screen or a network message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const said = vi.spyOn(toast, 'error')
    signedIn()
    server.use(http.get(url('/api/dashboard'), () => new Promise<HttpResponse<never>>(() => {})))
    renderApp(<AppRoutes />)

    expect(await screen.findByText(ar.errorPages.failed.title)).toBeTruthy()
    expect(said).not.toHaveBeenCalled()
  })
})
