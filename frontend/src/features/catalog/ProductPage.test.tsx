import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { holding, movement, productOf, showProduct, stockMe, variantOf } from '@/test/catalog'
import { csrf, nasrCity, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { moneyHead } from '@/test/money'

const product = productOf({
  variants: [
    variantOf(),
    variantOf({
      id: 'v2',
      sku: 'V-0000002',
      barcode: null,
      label: 'Brown',
      price: '1300.00',
      quantity_here: 1,
      stock_status: 'low',
    }),
  ],
})

const open = (tab = '') => renderApp(<AppRoutes />, { route: `/products/p1${tab}` })
const table = (name: string) => screen.findByRole('table', { name })

describe('a product page', () => {
  beforeEach(() => {
    signedIn(stockMe())
    showProduct(product)
  })

  it('shows the price with VAT and the facts of its kind', async () => {
    open()

    expect(await screen.findByRole('heading', { level: 1, name: product.name })).toBeTruthy()
    expect(screen.getByText('1,250.00')).toBeTruthy()
    expect(screen.getByText(ar.catalog.inclVat)).toBeTruthy()
    expect(screen.getByText(ar.catalog.materials.acetate)).toBeTruthy()
    expect(screen.queryByRole('button', { name: ar.catalog.archive })).toBeNull()
  })

  it('has no back button: the breadcrumb leads to the products and names this one', async () => {
    const { user, router } = open()
    await screen.findByRole('heading', { level: 1, name: product.name })

    const crumbs = within(screen.getByRole('navigation', { name: ar.shell.breadcrumb }))
    expect(crumbs.getByText(product.name).closest('li')?.getAttribute('aria-current')).toBe('page')
    expect(within(screen.getByRole('main')).queryByRole('link', { name: ar.nav.products })).toBeNull()

    server.use(http.get(url('/api/products'), () => paged([])))
    await user.click(crumbs.getByRole('link', { name: ar.nav.products }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/products'))
  })

  it('asks for the product as the active branch stocks it', async () => {
    let branch: string | null = null
    server.use(
      http.get(url('/api/products/p1'), ({ request }) => {
        branch = request.headers.get('X-Branch-Id')
        return HttpResponse.json({ data: product })
      }),
    )
    open()

    await screen.findByRole('heading', { level: 1 })
    expect(branch).toBe('b1')
  })

  it('lists the variants with this branch’s quantity, and prints labels for the ticked ones', async () => {
    const { user, router } = open('?tab=variants')
    const rows = within(await table(ar.catalog.tabs.variants))

    expect(rows.getByText('Black C2 52□18-140').getAttribute('dir')).toBe('ltr')
    expect(await rows.findByText(ar.catalog.stockStatus.low, { selector: '.text-warning' })).toBeTruthy()
    const print = screen.getByRole('button', { name: ar.catalog.variants.print })
    expect(print.hasAttribute('disabled')).toBe(true)

    await user.click(rows.getByRole('checkbox', { name: /V-0000002/ }))
    await user.click(print)

    expect(router.state.location.pathname).toBe('/labels')
    expect(router.state.location.search).toBe('')
    expect(JSON.parse(sessionStorage.getItem('optics.labels.selection')!)).toEqual({ ids: ['v2'], qty: [1] })
  })

  it('writes a lens’s minus powers with a real minus', async () => {
    showProduct(productOf({ kind: 'contact_lens', variants: [variantOf({ label: '-2.00 / -0.50 × 90' })] }))
    open('?tab=variants')

    expect(await screen.findByText('−2.00 / −0.50 × 90')).toBeTruthy()
  })

  it('has no stock tabs for a lens ordered from the lab', async () => {
    showProduct(productOf({ kind: 'spectacle_lens', stock_mode: 'ordered', variants: [] }))
    open('?tab=variants')

    await screen.findByRole('heading', { level: 1 })
    expect(screen.getAllByRole('tab')).toHaveLength(1)
  })

  describe.each([
    ['without costs.view', ['products.view'], false],
    ['with costs.view', ['products.view', 'costs.view'], true],
  ])('%s', (_, permissions, sees) => {
    beforeEach(() => signedIn(stockMe(permissions)))

    it('shows the shelf of each branch', async () => {
      server.use(
        http.get(url('/api/variants/v1/stock'), () => HttpResponse.json({ data: [holding({ location: 'رف A' })] })),
      )
      open('?tab=stock')
      const branches = within(await table(ar.catalog.tabs.stock))

      expect(branches.getByRole('columnheader', { name: ar.stock.location })).toBeTruthy()
      expect(await branches.findByText('رف A')).toBeTruthy()
    })

    it(`${sees ? 'shows' : 'hides'} the cost columns by branch`, async () => {
      server.use(
        http.get(url('/api/variants/v1/stock'), () =>
          HttpResponse.json({ data: [holding(sees ? { avg_cost: '400.0000', value: '800.00' } : {})] }),
        ),
      )
      open('?tab=stock')
      const branches = within(await table(ar.catalog.tabs.stock))

      expect(branches.queryByRole('columnheader', { name: moneyHead(ar.catalog.avgCost) }) !== null).toBe(sees)
      expect(branches.queryByRole('columnheader', { name: moneyHead(ar.catalog.value) }) !== null).toBe(sees)
      expect(branches.queryByText('800.00') !== null).toBe(sees)
    })

    it(`${sees ? 'shows' : 'hides'} the cost columns of the movements`, async () => {
      server.use(
        http.get(url('/api/variants/v1/movements'), () =>
          paged([movement(sees ? { unit_cost: '400.0000', avg_cost_after: '400.0000' } : {})]),
        ),
      )
      open('?tab=movements')
      const rows = within(await table(ar.catalog.tabs.movements))

      expect(rows.getByText('ADJ-MAA-2026-000001')).toBeTruthy()
      expect(rows.getByText('−1')).toBeTruthy()
      expect(rows.queryByRole('columnheader', { name: moneyHead(ar.catalog.unitCost) }) !== null).toBe(sees)
      expect(rows.queryByRole('columnheader', { name: moneyHead(ar.catalog.avgCostAfter) }) !== null).toBe(sees)
    })
  })

  it('reads the movements of the branch picked', async () => {
    const branches: (string | null)[] = []
    server.use(
      http.get(url('/api/variants/v1/movements'), ({ request }) => {
        branches.push(new URL(request.url).searchParams.get('branch_id'))
        return paged([])
      }),
    )
    const { user } = open('?tab=movements')
    expect(await screen.findByText(ar.catalog.movements.empty)).toBeTruthy()

    await pick(user, ar.catalog.branch, nasrCity.name, screen.getByRole('tabpanel'))

    await waitFor(() => expect(branches).toEqual(['b1', 'b2']))
  })

  it('archives after naming the product, for products.manage', async () => {
    signedIn(stockMe(['products.view', 'products.manage']))
    let sent = false
    server.use(
      csrf(),
      http.post(url('/api/products/p1/archive'), ({ request }) => {
        sent = request.headers.get('X-Branch-Id') === 'b1'
        return HttpResponse.json({ data: product })
      }),
    )
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.catalog.archive }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain(product.name)
    await user.click(within(dialog).getByRole('button', { name: ar.catalog.archive }))

    await waitFor(() => expect(sent).toBe(true))
  })

  it('says so when there is no such product', async () => {
    server.use(
      http.get(url('/api/products/p1'), () =>
        HttpResponse.json({ message: 'no', errors: { request: [{ code: 'not_found' }] } }, { status: 404 }),
      ),
    )
    open()

    expect(await screen.findByText(ar.catalog.notFound)).toBeTruthy()
  })
})
