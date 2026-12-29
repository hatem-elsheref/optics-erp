import { act, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { setAppearance, type HomeLayout } from '@/lib/appearance'
import { branchStore } from '@/lib/branchStore'
import { emptyDashboard } from '@/test/dashboard'
import { makeMe, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const FIX = '/stock/transfers?direction=in&status=sent'
const chip = (n: number) => ar.home.attention.transfers_incoming.replace('{{n}}', String(n))

/** As the server does with `stock.transfer`: every allowed branch's count; without it the key is not there. */
function serve(incoming?: Record<string, number>) {
  server.use(
    http.get(url('/api/dashboard'), () =>
      HttpResponse.json({
        data: { ...emptyDashboard(), ...(incoming ? { transfers_incoming_by_branch: incoming } : {}) },
      }),
    ),
  )
}

const fixes = () =>
  screen
    .queryAllByRole('link')
    .map((link) => link.getAttribute('href'))
    .filter((href) => href === FIX)

describe('incoming transfers on Home', () => {
  beforeEach(() => {
    signedIn(makeMe({ permissions: ['products.view', 'stock.transfer', 'users.manage', 'audit.view'] }))
  })

  it.each<HomeLayout>(['classic', 'timeline', 'brief', 'branches', 'launcher'])(
    'are said on the %s layout, leading to what waits to be received',
    async (homeLayout) => {
      setAppearance({ homeLayout })
      serve({ b1: 2, b2: 0 })
      renderApp(<AppRoutes />)

      if (homeLayout === 'launcher') {
        const option = await screen.findByRole('option', { name: new RegExp(ar.home.launcher.transfersIncoming) })
        expect(option.textContent).toContain('2')
      } else {
        await expect.poll(() => fixes().length).toBeGreaterThan(0)
      }
    },
  )

  it('words the chip with the active branch’s count, and follows a switch', async () => {
    setAppearance({ homeLayout: 'timeline' })
    serve({ b1: 2, b2: 0 })
    renderApp(<AppRoutes />)

    expect((await screen.findByRole('link', { name: chip(2) })).getAttribute('href')).toBe(FIX)
    act(() => branchStore.set('b2'))
    await expect.poll(() => screen.queryByRole('link', { name: chip(2) })).toBeNull()
  })

  it('says nothing when the dashboard does not send the count', async () => {
    setAppearance({ homeLayout: 'classic' })
    serve()
    renderApp(<AppRoutes />)

    await screen.findByText(ar.home.attention.clearTitle)
    expect(fixes()).toEqual([])
  })
})
