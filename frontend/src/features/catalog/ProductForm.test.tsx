import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { queryKeys } from '@/api/queryKeys'
import ar from '@/i18n/ar.json'
import { listBrandsAnswer, productOf, showProduct, stockMe, variantOf } from '@/test/catalog'
import { csrf, signedIn } from '@/test/me'
import { pick, picker } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const form = ar.catalog.form
const open = (route = '/products/new') => renderApp(<AppRoutes />, { route })
const kind = async (user: UserEvent, name: keyof typeof ar.catalog.kinds) =>
  user.click(await screen.findByRole('radio', { name: ar.catalog.kinds[name] }))
const row = (n: number) => within(screen.getByRole('group', { name: form.row.replace('{{n}}', String(n)) }))
const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: form.save }))

async function basics(user: UserEvent, name = 'راي بان', price = '1250') {
  await user.type(screen.getByLabelText(ar.catalog.name), name)
  await user.type(screen.getByLabelText(ar.catalog.price), price)
}

/** Records what is written: `METHOD path` and the JSON body, answering with `product`. */
function recordWrites(product = productOf({ variants: [] })) {
  const writes: [string, unknown][] = []
  const note = async (request: Request) =>
    void writes.push([`${request.method} ${new URL(request.url).pathname}`, await request.clone().json()])
  server.use(
    http.post(url('/api/products'), async ({ request }) => {
      await note(request)
      return HttpResponse.json({ data: product }, { status: 201 })
    }),
    http.patch(url('/api/products/p1'), async ({ request }) => {
      await note(request)
      return HttpResponse.json({ data: product })
    }),
    http.post(url('/api/products/p1/variants'), async ({ request }) => {
      await note(request)
      return HttpResponse.json({ data: [], meta: { created: 1, skipped: 0 } }, { status: 201 })
    }),
    http.patch(url('/api/variants/:id'), async ({ request }) => {
      await note(request)
      return HttpResponse.json({ data: variantOf() })
    }),
  )
  showProduct(product)
  return writes
}

describe('the product form', () => {
  beforeEach(() => {
    signedIn(stockMe(['products.view', 'products.manage']))
    listBrandsAnswer()
    server.use(csrf())
  })

  it('starts the first variant with a barcode scanned on a receipt (?barcode=)', async () => {
    const { user } = open('/products/new?barcode=6221234567890')
    await kind(user, 'frame')

    expect((row(1).getByLabelText(ar.catalog.variants.barcode) as HTMLInputElement).value).toBe('6221234567890')
  })

  it('asks for the kind first, then shows the fields of that kind only', async () => {
    const { user } = open()
    await screen.findByRole('heading', { level: 1, name: form.titleNew })
    expect(screen.queryByLabelText(ar.catalog.name)).toBeNull()

    await kind(user, 'frame')

    for (const label of [ar.catalog.material, ar.catalog.rim, ar.catalog.genderLabel]) {
      expect(picker(label)).toBeTruthy()
    }
    for (const label of [ar.catalog.lensDesign, ar.catalog.lensIndex, ar.catalog.replacement]) {
      expect(screen.queryByRole('button', { name: label })).toBeNull()
    }
    expect((screen.getByLabelText(ar.catalog.vatRate) as HTMLInputElement).value).toBe('14')
  })

  it('has no powers or variants for a lens ordered from the lab', async () => {
    const { user } = open()
    await kind(user, 'spectacle_lens')
    expect(screen.getByRole('button', { name: ar.catalog.grid.open })).toBeTruthy()

    await user.click(screen.getByRole('radio', { name: ar.catalog.stockModes.ordered }))

    expect(screen.queryByRole('button', { name: ar.catalog.grid.open })).toBeNull()
    expect(screen.queryByText(form.variantsTitle)).toBeNull()
  })

  it('creates a brand from what was searched for', async () => {
    let sent: unknown
    const oakley = { id: 'br2', name: 'Oakley' }
    server.use(
      http.post(url('/api/brands'), async ({ request }) => {
        sent = await request.json()
        // From now on the list has it, as the server's would.
        server.use(http.get(url('/api/brands'), () => HttpResponse.json({ data: [oakley] })))
        return HttpResponse.json({ data: oakley }, { status: 201 })
      }),
    )
    const { user } = open()
    await kind(user, 'frame')

    const brand = screen.getByRole('combobox', { name: ar.catalog.brand })
    await user.type(brand, 'Oakley')
    await user.click(await screen.findByRole('option', { name: form.brandCreate.replace('{{name}}', 'Oakley') }))

    await waitFor(() => expect(sent).toEqual({ name: 'Oakley' }))
    await waitFor(() => expect(brand.getAttribute('placeholder')).toBe('Oakley'))
  })

  it('saves a frame and then its colours, a colour repeating the sizes, and opens its page', async () => {
    const writes = recordWrites()
    const { user, router, client } = open()
    client.setQueryData(queryKeys.branchDomain('stock').list('b2', { x: 1 }), 'old')
    await kind(user, 'frame')
    await basics(user)
    await pick(user, ar.catalog.material, ar.catalog.materials.acetate)
    await user.type(row(1).getByLabelText(form.colorName), 'Black')
    await user.type(row(1).getByLabelText(form.eyeSize), '٥٢')
    await user.type(row(1).getByLabelText(ar.catalog.variants.barcode), '12345678{Enter}')
    await user.click(screen.getByRole('button', { name: form.addColour }))
    expect((row(2).getByLabelText(form.eyeSize) as HTMLInputElement).value).toBe('٥٢')
    await user.type(row(2).getByLabelText(form.colorName), 'Brown')
    await user.type(row(2).getByLabelText(form.priceOverride), '1300')
    await save(user)

    await waitFor(() => expect(router.state.location.pathname).toBe('/products/p1'))
    expect(writes).toEqual([
      [
        'POST /api/products',
        {
          kind: 'frame',
          brand_id: null,
          name: 'راي بان',
          description: null,
          stock_mode: 'stocked',
          price: '1250',
          vat_rate: '14',
          eta_item_code: null,
          reorder_point: null,
          material: 'acetate',
          rim: null,
          gender: null,
        },
      ],
      [
        'POST /api/products/p1/variants',
        {
          variants: [
            { color_name: 'Black', eye_size: '52', barcode: '12345678' },
            { color_name: 'Brown', eye_size: '52', price: '1300' },
          ],
        },
      ],
    ])
    // Every branch's stock is out of date, not only the active one's.
    expect(client.getQueryState(queryKeys.branchDomain('stock').list('b2', { x: 1 }))?.isInvalidated).toBe(true)
  })

  it('puts a refused variant on its row and does not add the product twice', async () => {
    const writes = recordWrites()
    server.use(
      http.post(
        url('/api/products/p1/variants'),
        () =>
          HttpResponse.json(
            { message: 'no', errors: { 'variants.1': [{ code: 'variant_duplicate' }] } },
            { status: 422 },
          ),
        { once: true },
      ),
    )
    const { user } = open()
    await kind(user, 'frame')
    await basics(user)
    // The second row stays blank and is not sent, so the server's row 1 is the third on screen.
    const add = screen.getByRole('button', { name: form.addRow })
    await user.click(add)
    await user.click(add)
    await user.type(row(1).getByLabelText(form.colorName), 'Black')
    await user.type(row(3).getByLabelText(form.colorName), 'black')
    await save(user)

    expect(await row(3).findByText(ar.errors.variant_duplicate)).toBeTruthy()
    expect(row(1).queryByText(ar.errors.variant_duplicate)).toBeNull()

    await save(user)
    await waitFor(() =>
      expect(writes.map(([line]) => line)).toEqual([
        'POST /api/products',
        'PATCH /api/products/p1',
        'POST /api/products/p1/variants',
      ]),
    )
  })

  it('refuses a row with nothing to tell it apart before anything is sent', async () => {
    const { user } = open()
    await kind(user, 'frame')
    await basics(user)
    await user.type(row(1).getByLabelText(ar.catalog.variants.barcode), '123')
    await save(user)

    expect(await row(1).findByText(form.rowNeeds)).toBeTruthy()
    expect(row(1).getByText(ar.errors.invalid)).toBeTruthy()
  })

  it('keeps the kind of a product that has variants, and adds new rows only', async () => {
    const writes = recordWrites(productOf())
    const { user, router } = open('/products/p1/edit')
    await screen.findByRole('heading', { level: 1, name: form.titleEdit })

    expect(screen.queryByRole('radio', { name: ar.catalog.kinds.frame })).toBeNull()
    expect(screen.getByText(ar.catalog.kinds.frame)).toBeTruthy()
    expect(screen.queryByRole('group', { name: form.row.replace('{{n}}', '1') })).toBeNull()

    const name = screen.getByLabelText(ar.catalog.name)
    await user.clear(name)
    await user.type(name, 'RB')
    await save(user)

    await waitFor(() => expect(router.state.location.pathname).toBe('/products/p1'))
    expect(writes.map(([line]) => line)).toEqual(['PATCH /api/products/p1'])
    expect(writes[0]![1]).toMatchObject({ kind: 'frame', name: 'RB', price: '1250.00', material: 'acetate' })
  })

  it('names the size of a solution on its one variant', async () => {
    const solution = productOf({ kind: 'solution', material: null, variants: [variantOf({ label: null })] })
    const writes = recordWrites(solution)
    const { user, router } = open()
    await kind(user, 'solution')
    await basics(user, 'محلول', '90')
    await user.type(screen.getByLabelText(form.sizeLabel), '360 ml')
    await save(user)

    await waitFor(() => expect(router.state.location.pathname).toBe('/products/p1'))
    expect(writes.at(-1)).toEqual(['PATCH /api/variants/v1', { variant_label: '360 ml' }])
  })

  it('asks before leaving with something typed', async () => {
    const { user, router } = open()
    await kind(user, 'frame')
    await user.type(screen.getByLabelText(ar.catalog.name), 'x')

    await user.click(screen.getByRole('link', { name: ar.common.cancel }))

    expect(await screen.findByRole('alertdialog', { name: ar.unsaved.title })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/products/new')
  })

  it('is closed to someone without products.manage', async () => {
    signedIn(stockMe())
    open()

    expect((await screen.findByRole('heading', { level: 1 })).textContent).not.toBe(form.titleNew)
  })
})
