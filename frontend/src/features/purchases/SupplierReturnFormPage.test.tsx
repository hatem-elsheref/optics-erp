import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { cairoToday } from '@/lib/time'
import { csrf, signedIn } from '@/test/me'
import { receiptOf, returnOf, showReceipt } from '@/test/purchases'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { buyerMe, listSuppliers, supplierOf } from '@/test/suppliers'
import { ar } from '@/test/words'

const open = () => renderApp(<AppRoutes />, { route: '/purchases/returns/new?receipt=r1' })
const quantityOf = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^كمية ${name}`) })
const record = () => screen.getByRole('button', { name: ar.purchases.returns.record })

describe('a return from a receipt', () => {
  let sent: unknown[]

  beforeEach(() => {
    sent = []
    signedIn(buyerMe())
    listSuppliers(supplierOf())
    showReceipt(receiptOf())
    server.use(
      csrf(),
      http.post(url('/api/supplier-returns'), async ({ request }) => {
        sent.push(await request.json())
        return HttpResponse.json({ data: returnOf() }, { status: 201 })
      }),
      http.get(url('/api/supplier-returns/sr1'), () => HttpResponse.json({ data: { ...returnOf(), lines: [] } })),
    )
  })

  it('caps each line at what the receipt brought and sends only the lines filled', async () => {
    const { user, router } = open()
    await screen.findByRole('heading', { level: 1, name: ar.purchases.returns.newTitle })
    await user.type(screen.getByRole('textbox', { name: ar.purchases.returns.reason }), 'عيب')

    await user.type(quantityOf('أوكلي OX8046'), '3')
    await user.click(record())
    const line = screen.getByRole('listitem', { name: /أوكلي OX8046/ })
    expect(await within(line).findByText(/المتاح: 2/)).toBeTruthy()
    expect(sent).toEqual([])

    await user.clear(quantityOf('أوكلي OX8046'))
    await user.type(quantityOf('أوكلي OX8046'), '1')
    await user.click(record())

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/returns/sr1'))
    expect(sent).toEqual([
      {
        supplier_id: 's1',
        goods_receipt_id: 'r1',
        returned_on: cairoToday(),
        reason: 'عيب',
        lines: [{ variant_id: 'v2', quantity: 1 }],
      },
    ])
  })

  it("puts the server's return_exceeds_receipt on the form line it names", async () => {
    server.use(
      http.post(url('/api/supplier-returns'), () =>
        HttpResponse.json(
          {
            message: 'no',
            errors: { 'lines.0.quantity': [{ code: 'return_exceeds_receipt', params: { available: 1 } }] },
          },
          { status: 422 },
        ),
      ),
    )
    const { user } = open()
    await screen.findByRole('heading', { level: 1, name: ar.purchases.returns.newTitle })
    await user.type(screen.getByRole('textbox', { name: ar.purchases.returns.reason }), 'عيب')
    // Only the second form line is sent, so the server's line 0 is form line 1.
    await user.type(quantityOf('أوكلي OX8046'), '2')
    await user.click(record())

    const line = screen.getByRole('listitem', { name: /أوكلي OX8046/ })
    expect(await within(line).findByText(/المتاح: 1/)).toBeTruthy()
    expect(screen.getByRole('listitem', { name: /راي بان RB5154/ }).textContent).not.toContain('المتاح')
  })

  it('offers only what is left after earlier returns', async () => {
    const receipt = receiptOf()
    showReceipt({
      ...receipt,
      lines: [
        { ...receipt.lines[0]!, returned_quantity: 3 },
        { ...receipt.lines[1]!, returned_quantity: 1 },
      ],
    })
    const { user } = open()
    await screen.findByRole('heading', { level: 1, name: ar.purchases.returns.newTitle })
    // The first line went back whole: it is not offered.
    expect(screen.queryByRole('listitem', { name: /راي بان RB5154/ })).toBeNull()
    const line = screen.getByRole('listitem', { name: /أوكلي OX8046/ })
    expect(line.textContent).toContain(`${ar.purchases.returns.returnable} 1`)

    await user.type(screen.getByRole('textbox', { name: ar.purchases.returns.reason }), 'عيب')
    await user.type(quantityOf('أوكلي OX8046'), '2')
    await user.click(record())
    expect(await within(line).findByText(/المتاح: 1/)).toBeTruthy()
    expect(sent).toEqual([])
  })

  it('says so when everything on the receipt went back', async () => {
    const receipt = receiptOf()
    showReceipt({ ...receipt, lines: receipt.lines.map((line) => ({ ...line, returned_quantity: line.quantity })) })
    open()
    expect(await screen.findByText(ar.purchases.returns.nothingLeft)).toBeTruthy()
    expect(screen.queryByRole('button', { name: ar.purchases.returns.record })).toBeNull()
  })
})
