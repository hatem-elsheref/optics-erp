import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { listBrandsAnswer, productOf, productRow, showProduct, stockMe } from '@/test/catalog'
import { signedIn } from '@/test/me'
import { listQuery, paged } from '@/test/paged'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const open = (route = '/products') => renderApp(<AppRoutes />, { route })
const table = () => screen.findByRole('table', { name: ar.nav.products })

describe('the products list', () => {
  let asked: Record<string, string>[]

  beforeEach(() => {
    asked = []
    signedIn(stockMe())
    listBrandsAnswer()
    server.use(
      http.get(url('/api/products'), ({ request }) => {
        asked.push(listQuery(request))
        expect(request.headers.get('X-Branch-Id')).toBe('b1')
        return paged([
          productRow(),
          productRow({
            id: 'p2',
            name: 'عدسة',
            kind: 'spectacle_lens',
            stock_mode: 'ordered',
            stock_status: null,
            brand: null,
          }),
          productRow({ id: 'p3', name: 'محلول', kind: 'solution', quantity_here: 1, stock_status: 'low', brand: null }),
          productRow({ id: 'p4', name: 'جراب', kind: 'accessory', quantity_here: 0, stock_status: 'out', brand: null }),
        ])
      }),
    )
  })

  it('shows each product with its brand, kind, price and stock here', async () => {
    open()
    const rows = within(await table())

    expect(rows.getByRole('link', { name: 'راي بان RB5154' }).getAttribute('href')).toBe('/products/p1')
    expect(rows.getByText('Ray-Ban')).toBeTruthy()
    expect(rows.getByText(ar.catalog.kinds.frame)).toBeTruthy()
    expect(rows.getAllByText('1,250.00')).toHaveLength(4)
    // The currency is said once, in the heading; the cells stay plain numbers.
    expect(rows.getByRole('columnheader', { name: 'السعر (ج.م)' })).toBeTruthy()
    expect(rows.queryByText(/1,250\.00 ج\.م/)).toBeNull()
    expect(rows.getByText(ar.catalog.stockStatus.in)).toBeTruthy()
    expect(rows.getByText(ar.catalog.stockStatus.low)).toBeTruthy()
    expect(rows.getByText(ar.catalog.stockStatus.out)).toBeTruthy()
    expect(rows.getByText(ar.catalog.ordered)).toBeTruthy()
    // Low is said in words, not by the colour of a dot alone.
    expect(rows.getByText(ar.catalog.stockStatus.low).className).not.toContain('sr-only')
    expect(rows.getByText(ar.catalog.stockStatus.in).className).toContain('sr-only')
  })

  it('keeps "clear filters" off until a filter is set, and offers "add" only to those who may', async () => {
    const { user } = open()
    await table()
    const clear = screen.getByRole('button', { name: ar.list.clearFilters })
    expect(clear.hasAttribute('disabled')).toBe(true)
    expect(screen.queryByRole('link', { name: ar.catalog.add })).toBeNull()

    await pick(user, ar.catalog.stockFilter, ar.catalog.stockStatus.low)

    await waitFor(() => expect(asked.at(-1)).toEqual({ stock: 'low' }))
    expect(clear.hasAttribute('disabled')).toBe(false)
    await user.click(clear)
    expect(clear.hasAttribute('disabled')).toBe(true)
  })

  it('links "add product" for products.manage', async () => {
    signedIn(stockMe(['products.view', 'products.manage']))
    open()

    expect((await screen.findByRole('link', { name: ar.catalog.add })).getAttribute('href')).toBe('/products/new')
  })

  it('opens the product when a scanner types its barcode into the search', async () => {
    const barcodes: (string | null)[] = []
    server.use(
      http.get(url('/api/variants/lookup'), ({ request }) => {
        barcodes.push(new URL(request.url).searchParams.get('barcode'))
        return HttpResponse.json({ data: { product: { id: 'p1' } } })
      }),
    )
    showProduct(productOf())
    const { user, router } = open()
    await table()

    await user.type(screen.getByRole('searchbox', { name: ar.catalog.search }), '2000000000015{Enter}')

    await waitFor(() => expect(router.state.location.pathname).toBe('/products/p1'))
    expect(barcodes).toEqual(['2000000000015'])
  })

  it('stays on the search when no variant has the barcode', async () => {
    server.use(
      http.get(url('/api/variants/lookup'), () =>
        HttpResponse.json({ message: 'no', errors: { request: [{ code: 'not_found' }] } }, { status: 404 }),
      ),
    )
    const { user, router } = open()
    await table()

    await user.type(screen.getByRole('searchbox', { name: ar.catalog.search }), '99999999{Enter}')

    await waitFor(() => expect(asked.at(-1)).toEqual({ q: '99999999' }))
    expect(router.state.location.pathname).toBe('/products')
    expect(screen.queryByText(ar.errors.not_found)).toBeNull()
  })

  it('is closed to someone without products.view', async () => {
    signedIn(stockMe([]))
    open()

    expect((await screen.findByRole('heading', { level: 1 })).textContent).not.toBe(ar.nav.products)
  })
})
