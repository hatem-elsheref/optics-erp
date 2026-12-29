import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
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
        client_ref: expect.stringMatching(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/),
      },
    ])
  })

  it('sends the same ref when a failed return is recorded again', async () => {
    const refs: string[] = []
    server.use(
      http.post(url('/api/supplier-returns'), async ({ request }) => {
        refs.push(((await request.json()) as { client_ref: string }).client_ref)
        return refs.length === 1
          ? HttpResponse.json({ message: 'down' }, { status: 500 })
          : HttpResponse.json({ data: returnOf() }, { status: 201 })
      }),
    )
    const { user, router } = open()
    await screen.findByRole('heading', { level: 1, name: ar.purchases.returns.newTitle })
    await user.type(screen.getByRole('textbox', { name: ar.purchases.returns.reason }), 'عيب')
    await user.type(quantityOf('أوكلي OX8046'), '1')
    await user.click(record())
    await waitFor(() => expect(refs).toHaveLength(1))
    await user.click(record())

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/returns/sr1'))
    expect(refs[0]).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/)
    expect(refs[1]).toBe(refs[0])
  })

  it('sends one return for two presses in the same moment', async () => {
    const { user } = open()
    await screen.findByRole('heading', { level: 1, name: ar.purchases.returns.newTitle })
    await user.type(screen.getByRole('textbox', { name: ar.purchases.returns.reason }), 'عيب')
    await user.type(quantityOf('أوكلي OX8046'), '1')
    const form = record().closest('form')!

    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(sent).toHaveLength(1))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(sent).toHaveLength(1)
  })

  it('opens from a fresh read of the receipt, not a stale cached one', async () => {
    const receipt = receiptOf()
    let reads = 0
    server.use(
      http.get(url('/api/receipts/r1'), () => {
        reads += 1
        // The first read is what a screen visited earlier cached; the second is what is true now.
        const back = reads === 1 ? 0 : 2
        return HttpResponse.json({
          data: { ...receipt, lines: [receipt.lines[0]!, { ...receipt.lines[1]!, returned_quantity: back }] },
        })
      }),
    )
    const { router } = open()
    expect(await screen.findByRole('listitem', { name: /أوكلي OX8046/ })).toBeTruthy()
    // Away to a blank return and back: the receipt is cached (and fresh by staleTime) from the first visit.
    await act(() => router.navigate('/purchases/returns/new'))
    await waitFor(() => expect(screen.queryByRole('listitem', { name: /أوكلي OX8046/ })).toBeNull())
    await act(() => router.navigate('/purchases/returns/new?receipt=r1'))
    expect(await screen.findByRole('listitem', { name: /راي بان RB5154/ })).toBeTruthy()

    await waitFor(() => expect(reads).toBe(2))
    expect(screen.queryByRole('listitem', { name: /أوكلي OX8046/ })).toBeNull()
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
