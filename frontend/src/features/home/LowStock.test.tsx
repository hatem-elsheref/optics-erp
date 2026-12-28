import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { setAppearance, type HomeLayout } from '@/lib/appearance'
import { emptyDashboard } from '@/test/dashboard'
import { makeMe, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const open = () => renderApp(<AppRoutes />)
const chip = ar.home.attention.low_stock.replace('{{n}}', '3')

/** As the server does: `low_stock` only for a request that names a branch. */
function serve(low: number) {
  const branches: (string | null)[] = []
  server.use(
    http.get(url('/api/dashboard'), ({ request }) => {
      const branch = request.headers.get('X-Branch-Id')
      branches.push(branch)
      return HttpResponse.json({ data: { ...emptyDashboard(), ...(branch ? { low_stock: low } : {}) } })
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
      const branches = serve(3)
      open()

      if (homeLayout === 'launcher') {
        const option = await screen.findByRole('option', { name: new RegExp(ar.home.launcher.lowStock) })
        expect(option.textContent).toContain('3')
      } else {
        await expect.poll(() => hrefs().length).toBeGreaterThan(0)
      }
      // The shop-wide summary stays shop-wide; only the count is asked of the branch.
      expect(branches).toContain(null)
      expect(branches).toContain('b1')
    },
  )

  it('words the chip with the count', async () => {
    setAppearance({ homeLayout: 'timeline' })
    serve(3)
    open()

    const link = await screen.findByRole('link', { name: chip })
    expect(link.getAttribute('href')).toBe('/stock?status=low')
  })

  it('says nothing when nothing is low', async () => {
    setAppearance({ homeLayout: 'classic' })
    const branches = serve(0)
    open()

    await screen.findByText(ar.home.attention.clearTitle)
    await expect.poll(() => branches).toContain('b1')
    expect(hrefs()).toEqual([])
  })

  it('does not ask for someone without products.view', async () => {
    signedIn(makeMe())
    setAppearance({ homeLayout: 'classic' })
    const branches = serve(3)
    open()

    await screen.findByText(ar.home.attention.clearTitle)
    expect(branches).toEqual([null])
  })
})
