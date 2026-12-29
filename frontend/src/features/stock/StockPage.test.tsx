import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { listBrandsAnswer, stockMe } from '@/test/catalog'
import { csrf, maadi, signedIn } from '@/test/me'
import { listQuery, meta } from '@/test/paged'
import { renderApp } from '@/test/render'
import { rowAction, rowMenu } from '@/test/rowMenu'
import { server, url } from '@/test/server'
import { stockRow } from '@/test/stock'

import type { StockRow } from './api'

const open = (route = '/stock') => renderApp(<AppRoutes />, { route })
const table = () => screen.findByRole('table', { name: ar.nav.stock })
const COUNTS = { in: 7, low: 2, out: 4 }

/** A page of the list, with the status counts the server sends beside it. */
const levels = (rows: StockRow[]) =>
  HttpResponse.json({ data: rows, meta: { ...meta({ total: rows.length }), counts: COUNTS } })

describe('the stock page', () => {
  let asked: Record<string, string>[]

  beforeEach(() => {
    asked = []
    signedIn(stockMe())
    listBrandsAnswer()
    server.use(
      http.get(url('/api/stock'), ({ request }) => {
        expect(request.headers.get('X-Branch-Id')).toBe('b1')
        asked.push(listQuery(request))
        return levels([stockRow()])
      }),
    )
  })

  it('shows the branch’s levels with a count for each status, and no costs without costs.view', async () => {
    open()
    const rows = within(await table())

    expect(rows.getByRole('link', { name: 'راي بان RB5154' }).getAttribute('href')).toBe('/products/p1')
    expect(rows.getByText(ar.catalog.stockStatus.low)).toBeTruthy()
    expect(rows.queryByText(ar.stock.value)).toBeNull()
    expect(screen.queryByText(ar.stock.totalValue)).toBeNull()
    expect(screen.queryByRole('link', { name: ar.stock.adjust })).toBeNull()
    expect(await screen.findByRole('radio', { name: `${ar.catalog.stockStatus.low} 2` })).toBeTruthy()
    expect(screen.getByRole('radio', { name: `${ar.catalog.stockStatus.in} 7` })).toBeTruthy()
    expect(screen.getByRole('radio', { name: `${ar.catalog.stockStatus.out} 4` })).toBeTruthy()
    // One request says the rows and the counts.
    expect(asked).toEqual([{}])
    expect(screen.getByRole('link', { name: ar.stock.adjustments }).getAttribute('href')).toBe('/stock/adjustments')
  })

  it('shows what is on its way here beside the quantity, and nothing when none is', async () => {
    server.use(
      http.get(url('/api/stock'), () =>
        levels([stockRow({ in_transit: 4 }), stockRow({ variant: { ...stockRow().variant, id: 'v2' } })]),
      ),
    )
    open()
    const rows = within(await table())
    expect(rows.getByRole('columnheader', { name: ar.stock.inTransit })).toBeTruthy()
    expect(rows.getByText('+4')).toBeTruthy()
    expect(rows.queryAllByText(/^\+/)).toHaveLength(1)
    // The page's own link, beside the menu's.
    const links = screen.getAllByRole('link', { name: ar.nav.transfers })
    expect(links.length).toBeGreaterThan(1)
    expect(links.every((link) => link.getAttribute('href') === '/stock/transfers')).toBe(true)
  })

  it('filters by status, and clears it', async () => {
    const { user } = open()
    await table()

    await user.click(await screen.findByRole('radio', { name: `${ar.catalog.stockStatus.low} 2` }))

    await waitFor(() => expect(asked.at(-1)).toEqual({ status: 'low' }))
    await user.click(screen.getByRole('button', { name: ar.list.clearFilters }))
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: ar.list.all }).getAttribute('aria-checked')).toBe('true'),
    )
  })

  it('opens filtered from the URL, and sends a scanned code as the search', async () => {
    const { user } = open('/stock?status=low')
    await table()
    expect(asked[0]).toEqual({ status: 'low' })

    await user.type(screen.getByRole('searchbox', { name: ar.stock.search }), '2000000000015{Enter}')

    await waitFor(() => expect(asked.at(-1)).toEqual({ status: 'low', q: '2000000000015' }))
  })

  it('shows values and the branch total with costs.view, and "new adjustment" with stock.adjust', async () => {
    signedIn(stockMe(['products.view', 'costs.view', 'stock.adjust']))
    server.use(
      http.get(url('/api/stock'), () => levels([stockRow({ avg_cost: '100.0000', value: '200.00' })])),
      http.get(url('/api/stock/valuation'), () =>
        HttpResponse.json({
          data: [{ branch: maadi, quantity: 12, value: '5400.50' }],
          meta: { totals: { quantity: 12, value: '5400.50' } },
        }),
      ),
    )
    open()

    expect(within(await table()).getByText('200.00')).toBeTruthy()
    expect(await screen.findByText('5,400.50')).toBeTruthy()
    expect(screen.getByRole('link', { name: ar.stock.adjust }).getAttribute('href')).toBe('/stock/adjustments/new')
  })

  it('sets a row’s shelf and reorder point, sending only what changed, and shows it', async () => {
    signedIn(stockMe(['products.view', 'stock.adjust']))
    let saved = stockRow({ location: null, branch_reorder_point: null })
    const sent: { body: unknown; branch: string | null }[] = []
    server.use(
      csrf(),
      http.get(url('/api/stock'), () => levels([saved])),
      http.patch(url('/api/stock/levels/v1'), async ({ request }) => {
        sent.push({ body: await request.json(), branch: request.headers.get('X-Branch-Id') })
        saved = stockRow({ location: 'درج 3', branch_reorder_point: null })
        return HttpResponse.json({ data: { variant_id: 'v1', location: 'درج 3', reorder_point: null } })
      }),
    )
    const { user } = open()
    const row = async () => within(await table()).getAllByRole('row')[1]!

    await rowAction(user, await row(), ar.stock.editShelf)
    const sheet = within(await screen.findByRole('dialog', { name: ar.stock.editShelf }))
    // The inherited point is not the branch's own: the field starts empty.
    expect(sheet.getByLabelText<HTMLInputElement>(ar.catalog.reorderPoint).value).toBe('')
    await user.type(sheet.getByLabelText(ar.stock.location), 'درج 3')
    await user.click(sheet.getByRole('button', { name: ar.common.save }))

    expect(await within(await table()).findByText('درج 3')).toBeTruthy()
    expect(sent).toEqual([{ body: { location: 'درج 3' }, branch: 'b1' }])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('takes Arabic digits for the reorder point, and clears it', async () => {
    signedIn(stockMe(['products.view', 'stock.adjust']))
    const sent: unknown[] = []
    server.use(
      csrf(),
      http.get(url('/api/stock'), () => levels([stockRow({ location: 'رف B2', branch_reorder_point: 5 })])),
      http.patch(url('/api/stock/levels/v1'), async ({ request }) => {
        sent.push(await request.json())
        return HttpResponse.json({ data: { variant_id: 'v1', location: 'رف B2', reorder_point: 12 } })
      }),
    )
    const { user } = open()
    const edit = async () => {
      await rowAction(user, within(await table()).getAllByRole('row')[1]!, ar.stock.editShelf)
      return within(await screen.findByRole('dialog', { name: ar.stock.editShelf }))
    }

    let sheet = await edit()
    await user.clear(sheet.getByLabelText(ar.catalog.reorderPoint))
    await user.type(sheet.getByLabelText(ar.catalog.reorderPoint), '١٢')
    await user.click(sheet.getByRole('button', { name: ar.common.save }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    sheet = await edit()
    await user.clear(sheet.getByLabelText(ar.catalog.reorderPoint))
    await user.click(sheet.getByRole('button', { name: ar.common.save }))
    await waitFor(() => expect(sent).toEqual([{ reorder_point: 12 }, { reorder_point: null }]))
  })

  it('offers no shelf editing without stock.adjust', async () => {
    const { user } = open()
    const row = within(await table()).getAllByRole('row')[1]!

    expect(await rowMenu(user, row)).toEqual([])
  })

  it('is closed to someone without products.view', async () => {
    signedIn(stockMe([]))
    open()
    expect((await screen.findByRole('heading', { level: 1 })).textContent).not.toBe(ar.nav.stock)
  })
})
