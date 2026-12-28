import { screen, waitFor, within } from '@testing-library/react'
import { http } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { stockMe } from '@/test/catalog'
import { signedIn } from '@/test/me'
import { listQuery, paged } from '@/test/paged'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const open = () => renderApp(<AppRoutes />, { route: '/stock/adjustments' })
const table = () => screen.findByRole('table', { name: ar.adjustment.list })

const row = {
  id: 'a1',
  number: 'ADJ-MAA-2026-000001',
  reason: 'damaged',
  adjusted_on: '2026-12-28',
  note: null,
  user: { id: 'u1', name: 'سارة' },
  lines_count: 3,
  created_at: '2026-12-28T09:00:00+02:00',
}

describe('the adjustments list', () => {
  let asked: Record<string, string>[]

  beforeEach(() => {
    asked = []
    signedIn(stockMe())
    server.use(
      http.get(url('/api/stock/adjustments'), ({ request }) => {
        expect(request.headers.get('X-Branch-Id')).toBe('b1')
        asked.push(listQuery(request))
        return paged([row])
      }),
    )
  })

  it('lists number, reason, date, user and line count, and opens a row', async () => {
    server.use(http.get(url('/api/stock/adjustments/a1'), () => new Response(null, { status: 404 })))
    const { user, router } = open()
    const rows = within(await table())

    expect(rows.getByRole('link', { name: row.number }).getAttribute('href')).toBe('/stock/adjustments/a1')
    expect(rows.getByText(ar.adjustment.reasons.damaged)).toBeTruthy()
    expect(rows.getByText(/28 ديسمبر/)).toBeTruthy()
    expect(rows.getByText('سارة')).toBeTruthy()
    expect(rows.getByText('3')).toBeTruthy()
    expect(asked).toEqual([{}])
    expect(screen.queryByRole('link', { name: ar.stock.adjust })).toBeNull()

    rows.getAllByRole('row')[1]!.focus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(router.state.location.pathname).toBe('/stock/adjustments/a1'))
  })

  it('offers a new one with stock.adjust, and says when there is none', async () => {
    signedIn(stockMe(['products.view', 'stock.adjust']))
    server.use(http.get(url('/api/stock/adjustments'), () => paged([])))
    open()

    expect(await screen.findByText(ar.adjustment.listEmpty)).toBeTruthy()
    expect(screen.getAllByRole('link', { name: ar.stock.adjust })[0]!.getAttribute('href')).toBe(
      '/stock/adjustments/new',
    )
  })

  it('is closed to someone without products.view', async () => {
    signedIn(stockMe([]))
    open()
    expect((await screen.findByRole('heading', { level: 1 })).textContent).not.toBe(ar.adjustment.list)
  })
})
