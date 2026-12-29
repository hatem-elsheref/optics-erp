import { act, screen, within } from '@testing-library/react'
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

const open = () => renderApp(<AppRoutes />)
const chip = ar.home.attention.low_stock.replace('{{n}}', '3')

/** As the server does: every allowed branch's count, asked without a branch. */
function serve(low: Record<string, number>) {
  const branches: (string | null)[] = []
  server.use(
    http.get(url('/api/dashboard'), ({ request }) => {
      branches.push(request.headers.get('X-Branch-Id'))
      return HttpResponse.json({ data: { ...emptyDashboard(), low_stock_by_branch: low } })
    }),
  )
  return branches
}

const hrefs = () =>
  screen
    .queryAllByRole('link')
    .map((link) => link.getAttribute('href'))
    .filter((href) => href === '/stock?status=low')

describe('low stock on Home', () => {
  beforeEach(() => {
    signedIn(makeMe({ permissions: ['products.view', 'users.manage', 'audit.view'] }))
  })

  it.each<HomeLayout>(['classic', 'timeline', 'brief', 'branches', 'launcher'])(
    'is said on the %s layout, leading to the low list',
    async (homeLayout) => {
      setAppearance({ homeLayout })
      const branches = serve({ b1: 3, b2: 9 })
      open()

      if (homeLayout === 'launcher') {
        const option = await screen.findByRole('option', { name: new RegExp(ar.home.launcher.lowStock) })
        expect(option.textContent).toContain('3')
      } else {
        await expect.poll(() => hrefs().length).toBeGreaterThan(0)
      }
      // One request, shop-wide: the branch's count comes with it.
      expect(branches).toEqual([null])
    },
  )

  it.each<HomeLayout>(['classic', 'timeline', 'brief'])(
    'puts the day’s work before the security alert on the %s layout',
    async (homeLayout) => {
      setAppearance({ homeLayout })
      server.use(
        http.get(url('/api/dashboard'), () =>
          HttpResponse.json({
            data: {
              ...emptyDashboard(),
              attention: [{ code: 'failed_logins', params: { count: 4 } }],
              low_stock_by_branch: { b1: 3 },
            },
          }),
        ),
      )
      open()

      // The classic layout also has a failed sign-ins tile above: its attention list is what is ordered.
      const scope = () =>
        homeLayout === 'classic' ? within(screen.getByRole('list', { name: ar.home.attention.title })) : screen
      const order = () =>
        scope()
          .queryAllByRole('link')
          .map((link) => link.getAttribute('href'))
          .filter((href) => href === '/stock?status=low' || href === '/audit?event=auth.login_failed')
      await expect.poll(() => new Set(order()).size).toBe(2)
      expect(order()[0]).toBe('/stock?status=low')
    },
  )

  it('words the chip with the count', async () => {
    setAppearance({ homeLayout: 'timeline' })
    serve({ b1: 3, b2: 9 })
    open()

    const link = await screen.findByRole('link', { name: chip })
    expect(link.getAttribute('href')).toBe('/stock?status=low')
  })

  it('says nothing when nothing is low', async () => {
    setAppearance({ homeLayout: 'classic' })
    const branches = serve({ b1: 0, b2: 9 })
    open()

    await screen.findByText(ar.home.attention.clearTitle)
    expect(branches).toEqual([null])
    expect(hrefs()).toEqual([])
  })

  it('follows the active branch from the same answer', async () => {
    setAppearance({ homeLayout: 'timeline' })
    const branches = serve({ b1: 3, b2: 9 })
    open()
    await screen.findByRole('link', { name: chip })

    act(() => branchStore.set('b2'))

    await screen.findByRole('link', { name: ar.home.attention.low_stock.replace('{{n}}', '9') })
    expect(branches).toEqual([null])
  })
})
