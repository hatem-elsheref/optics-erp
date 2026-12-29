import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { holding, productOf, showProduct, stockMe, variantOf } from '@/test/catalog'
import { csrf, nasrCity, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { rowAction, rowMenu } from '@/test/rowMenu'
import { server, url } from '@/test/server'

const product = productOf({
  variants: [
    variantOf({ price_override: '1300.00', price: '1300.00' }),
    variantOf({ id: 'v2', sku: 'V-0000002', barcode: null, label: 'Brown' }),
    variantOf({ id: 'v3', sku: 'V-0000003', label: 'Red', archived_at: '2026-12-01T00:00:00Z' }),
  ],
})
const open = (tab = '?tab=variants') => renderApp(<AppRoutes />, { route: `/products/p1${tab}` })
const table = () => screen.findByRole('table', { name: ar.catalog.tabs.variants })

const rowOf = async (name: RegExp) =>
  within(await table())
    .getByText(name)
    .closest('tr')!

function patches() {
  const sent: [string, unknown][] = []
  server.use(
    http.patch(url('/api/variants/:id'), async ({ request, params }) => {
      sent.push([String(params.id), await request.json()])
      return HttpResponse.json({ data: variantOf() })
    }),
  )
  return sent
}

describe('variants of a product', () => {
  beforeEach(() => {
    signedIn(stockMe(['products.view', 'products.manage']))
    showProduct(product)
    server.use(csrf())
  })

  it('leaves archived ones out of "select all"', async () => {
    const { user, router } = open()
    await table()

    await user.click(screen.getByRole('checkbox', { name: ar.catalog.variants.selectAll }))
    await user.click(screen.getByRole('button', { name: ar.catalog.variants.print }))

    expect(router.state.location.pathname).toBe('/labels')
    expect(JSON.parse(sessionStorage.getItem('optics.labels.selection')!)).toEqual({ ids: ['v1', 'v2'], qty: [1, 1] })
  })

  it('changes a variant’s price, reorder point and barcode, sending what changed', async () => {
    const sent = patches()
    const { user } = open()
    await rowAction(user, await rowOf(/Black/), ar.common.edit)
    const sheet = within(await screen.findByRole('dialog'))

    await user.clear(sheet.getByLabelText(ar.catalog.form.priceOverride))
    await user.type(sheet.getByLabelText(ar.catalog.reorderPoint), '4')
    await user.click(sheet.getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(sent).toEqual([['v1', { price: null, reorder_point: 4 }]]))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('puts a taken barcode under the field', async () => {
    server.use(
      http.patch(url('/api/variants/v1'), () =>
        HttpResponse.json({ message: 'no', errors: { barcode: [{ code: 'barcode_taken' }] } }, { status: 422 }),
      ),
    )
    const { user } = open()
    await rowAction(user, await rowOf(/Black/), ar.common.edit)
    const sheet = within(await screen.findByRole('dialog'))

    await user.clear(sheet.getByLabelText(ar.catalog.variants.barcode))
    await user.type(sheet.getByLabelText(ar.catalog.variants.barcode), '12345678')
    await user.click(sheet.getByRole('button', { name: ar.common.save }))

    expect(await sheet.findByText(ar.errors.barcode_taken)).toBeTruthy()
  })

  it('archives after asking, and restores at once', async () => {
    const sent = patches()
    const { user } = open()
    await rowAction(user, await rowOf(/Black/), ar.catalog.archive)
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: ar.catalog.archive }))
    await waitFor(() => expect(sent).toEqual([['v1', { archived: true }]]))

    await rowAction(user, await rowOf(/Red/), ar.catalog.restore)
    await waitFor(() => expect(sent.at(-1)).toEqual(['v3', { archived: false }]))
  })

  it('offers no edit and no restore on an archived product', async () => {
    showProduct(productOf({ ...product, archived_at: '2026-12-01T00:00:00Z' }))
    const { user } = open()

    // Archiving a variant of it is still taken (`UpdateVariant`); nothing else is.
    expect(await rowMenu(user, await rowOf(/Black/))).toEqual([ar.catalog.archive])
    expect(await rowMenu(user, await rowOf(/Red/))).toEqual([])
  })

  it('generates the missing barcodes', async () => {
    let body: unknown
    server.use(
      http.post(url('/api/variants/barcodes'), async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: [], meta: { generated: 1 } })
      }),
    )
    const { user } = open()
    await table()

    await user.click(screen.getByRole('button', { name: ar.catalog.variants.generate }))

    await waitFor(() => expect(body).toEqual({ product_id: 'p1' }))
    expect(await screen.findByText(ar.catalog.variants.generated.replace('{{n}}', '1'))).toBeTruthy()
  })

  it('offers no changes without products.manage', async () => {
    signedIn(stockMe())
    open()
    const rows = within(await table())

    expect(rows.queryByRole('button', { name: /إجراءات/ })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.catalog.variants.generate })).toBeNull()
  })
})

describe('a product page, between tabs', () => {
  beforeEach(() => {
    signedIn(stockMe())
    showProduct(product)
    server.use(
      http.get(url('/api/variants/:id/stock'), () => HttpResponse.json({ data: [holding()] })),
      http.get(url('/api/variants/:id/movements'), () => paged([])),
    )
  })

  it('keeps the variant and branch picked', async () => {
    const { user, router } = open('?tab=movements')
    await screen.findByText(ar.catalog.movements.empty)
    await pick(user, ar.catalog.branch, nasrCity.name, screen.getByRole('tabpanel'))
    await user.click(screen.getByRole('combobox', { name: ar.catalog.variants.label }))
    await user.click(await screen.findByRole('option', { name: /V-0000002/ }))

    await user.click(screen.getByRole('tab', { name: ar.catalog.tabs.stock }))
    await user.click(screen.getByRole('tab', { name: ar.catalog.tabs.overview }))
    await user.click(screen.getByRole('tab', { name: ar.catalog.tabs.movements }))

    const search = new URLSearchParams(router.state.location.search)
    expect([search.get('variant'), search.get('branch')]).toEqual(['v2', 'b2'])
  })
})

describe('archiving a product', () => {
  let sent: string[]

  beforeEach(() => {
    signedIn(stockMe(['products.view', 'products.manage']))
    sent = []
    server.use(
      csrf(),
      http.post(url('/api/products/p1/:action'), ({ params }) => {
        sent.push(String(params.action))
        return HttpResponse.json({ data: product })
      }),
    )
  })

  it('can be undone from the toast', async () => {
    showProduct(product)
    const { user } = open('')

    await user.click(await screen.findByRole('button', { name: ar.catalog.archive }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: ar.catalog.archive }))
    await user.click(await screen.findByRole('button', { name: ar.common.undo }))

    await waitFor(() => expect(sent).toEqual(['archive', 'restore']))
    expect(await screen.findByText(ar.common.undone)).toBeTruthy()
  })

  it('is taken back with "restore"', async () => {
    showProduct(productOf({ archived_at: '2026-12-01T00:00:00Z' }))
    const { user } = open('')

    await user.click(await screen.findByRole('button', { name: ar.catalog.restore }))

    await waitFor(() => expect(sent).toEqual(['restore']))
  })
})
