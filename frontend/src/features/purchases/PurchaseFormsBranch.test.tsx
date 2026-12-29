import { act, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { branchStore } from '@/lib/branchStore'
import { csrf, maadi, nasrCity, signedIn } from '@/test/me'
import { pick } from '@/test/pick'
import { lastPricesAre, receiptOf, returnOf, returnsAre, showReceipt } from '@/test/purchases'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { lookupOf } from '@/test/stock'
import { buyerMe, listSuppliers, supplierOf } from '@/test/suppliers'
import { ar } from '@/test/words'

const switchTo = (id: string) => act(() => branchStore.set(id))
const isolated = (text: string) => `\u2068${text}\u2069`
const scanField = () => screen.findByPlaceholderText<HTMLInputElement>(ar.placeholders.scan)
const quantityOf = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^كمية ${name}`) })
const name = 'راي بان RB5154'
const draft = receiptOf({ status: 'draft', number: null, payment_status: null })

/** Every write's path and `X-Branch-Id`; lookups by branch. */
let writes: string[]
let looked: string[]

beforeEach(() => {
  writes = []
  looked = []
  signedIn(buyerMe())
  listSuppliers(supplierOf())
  lastPricesAre()
  returnsAre()
  const write =
    (path: string) =>
    ({ request }: { request: Request }) => {
      writes.push(`${request.method} ${path} ${request.headers.get('X-Branch-Id')}`)
    }
  server.use(
    csrf(),
    http.get(url('/api/variants/lookup'), ({ request }) => {
      looked.push(request.headers.get('X-Branch-Id') ?? '')
      return HttpResponse.json({ data: lookupOf() })
    }),
    http.post(url('/api/receipts'), (info) => {
      write('/receipts')(info)
      return HttpResponse.json({ data: draft }, { status: 201 })
    }),
    http.patch(url('/api/receipts/r1'), (info) => {
      write('/receipts/r1')(info)
      return HttpResponse.json({ data: draft })
    }),
    http.post(url('/api/supplier-returns'), (info) => {
      write('/supplier-returns')(info)
      return HttpResponse.json({ data: returnOf() }, { status: 201 })
    }),
    http.get(url('/api/supplier-returns/sr1'), () => HttpResponse.json({ data: { ...returnOf(), lines: [] } })),
  )
})

describe('the branch a purchase form writes to', () => {
  it('keeps a new receipt in the branch it opened in, and its retry after a failed post too', async () => {
    let posts = 0
    server.use(
      http.post(url('/api/receipts/r1/post'), (info) => {
        writes.push(`POST /receipts/r1/post ${info.request.headers.get('X-Branch-Id')}`)
        posts += 1
        return posts === 1
          ? HttpResponse.json({ message: 'down' }, { status: 500 })
          : HttpResponse.json({ data: receiptOf() })
      }),
      http.get(url('/api/receipts/r1'), () => HttpResponse.json({ data: receiptOf() })),
    )
    const { user, router } = renderApp(<AppRoutes />, { route: '/purchases/new' })
    await scanField()
    await pick(user, ar.purchases.form.supplier, 'النور للبصريات')
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantityOf(name).value).toBe('1'))
    await user.type(screen.getByRole('textbox', { name: new RegExp(`^تكلفة وحدة ${name}`) }), '10')
    await user.click(screen.getByRole('button', { name: ar.purchases.form.post }))
    await waitFor(() => expect(posts).toBe(1))

    await switchTo('b2')
    expect(await screen.findByText(ar.purchases.form.openedIn.replace('{{branch}}', isolated(maadi.name)))).toBeTruthy()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantityOf(name).value).toBe('2'))
    await user.click(screen.getByRole('button', { name: ar.purchases.form.post }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/r1'))
    expect(looked).toEqual(['b1', 'b1'])
    expect(writes).toEqual([
      'POST /receipts b1',
      'POST /receipts/r1/post b1',
      'PATCH /receipts/r1 b1',
      'POST /receipts/r1/post b1',
    ])
  })

  it('keeps an open draft after a switch, nothing discarded, and saves it in its own branch', async () => {
    showReceipt(draft)
    const { user, router } = renderApp(<AppRoutes />, { route: '/purchases/r1/edit' })
    await screen.findByRole('heading', { level: 1, name: ar.purchases.form.editTitle })
    await user.clear(quantityOf('أوكلي OX8046'))
    await user.type(quantityOf('أوكلي OX8046'), '5')

    await switchTo('b2')
    expect(await screen.findByText(ar.purchases.form.openedIn.replace('{{branch}}', isolated(maadi.name)))).toBeTruthy()
    expect(quantityOf('أوكلي OX8046').value).toBe('5')
    expect(screen.queryByRole('button', { name: /ابدأ من جديد/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: ar.purchases.form.saveDraft }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/r1'))
    expect(writes).toEqual(['PATCH /receipts/r1 b1'])
  })

  it('records a blank return in the branch it opened in, and starts over in the live one', async () => {
    const { user, router } = renderApp(<AppRoutes />, { route: '/purchases/returns/new' })
    await scanField()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantityOf(name).value).toBe('1'))

    await switchTo('b2')
    const banner = ar.purchases.returns.openedIn.replace('{{branch}}', isolated(maadi.name))
    expect(await screen.findByText(banner)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: ar.common.startOver.replace('{{branch}}', isolated(nasrCity.name)) }),
    ).toBeTruthy()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantityOf(name).value).toBe('2'))
    await pick(user, ar.purchases.form.supplier, 'النور للبصريات')
    await user.type(screen.getByRole('textbox', { name: ar.purchases.returns.reason }), 'عيب')
    await user.click(screen.getByRole('button', { name: ar.purchases.returns.record }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/returns/sr1'))
    expect(looked).toEqual(['b1', 'b1'])
    expect(writes).toEqual(['POST /supplier-returns b1'])
  })

  it('keeps a return from a receipt open after a switch and records it in the receipt’s branch', async () => {
    showReceipt(receiptOf())
    const { user, router } = renderApp(<AppRoutes />, { route: '/purchases/returns/new?receipt=r1' })
    await screen.findByRole('heading', { level: 1, name: ar.purchases.returns.newTitle })
    await user.type(screen.getByRole('textbox', { name: ar.purchases.returns.reason }), 'عيب')
    await user.type(quantityOf('أوكلي OX8046'), '1')

    await switchTo('b2')
    expect(
      await screen.findByText(ar.purchases.returns.openedIn.replace('{{branch}}', isolated(maadi.name))),
    ).toBeTruthy()
    expect(quantityOf('أوكلي OX8046').value).toBe('1')
    await user.click(screen.getByRole('button', { name: ar.purchases.returns.record }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/returns/sr1'))
    expect(writes).toEqual(['POST /supplier-returns b1'])
  })
})
