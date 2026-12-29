import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { csrf, signedIn } from '@/test/me'
import { receiptOf, returnsAre, showReceipt } from '@/test/purchases'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { buyerMe, listSuppliers, supplierOf } from '@/test/suppliers'
import { ar } from '@/test/words'

const draft = receiptOf({ status: 'draft', number: null, payment_status: null, discount: '10.00' })
const quantityOf = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^كمية ${name}`) })

describe('editing a receipt draft', () => {
  let patched: unknown[]
  let created: number

  beforeEach(() => {
    patched = []
    created = 0
    signedIn(buyerMe())
    listSuppliers(supplierOf())
    showReceipt(draft)
    returnsAre()
    server.use(
      csrf(),
      http.patch(url('/api/receipts/r1'), async ({ request }) => {
        patched.push(await request.json())
        return HttpResponse.json({ data: draft })
      }),
      http.post(url('/api/receipts'), () => {
        created++
        return HttpResponse.json({ data: draft }, { status: 201 })
      }),
    )
  })

  it('starts from the saved draft and sends the whole draft back to the same receipt', async () => {
    const { user, router } = renderApp(<AppRoutes />, { route: '/purchases/r1/edit' })
    await screen.findByRole('heading', { level: 1, name: ar.purchases.form.editTitle })
    expect(quantityOf('أوكلي OX8046').value).toBe('2')

    await user.clear(quantityOf('أوكلي OX8046'))
    await user.type(quantityOf('أوكلي OX8046'), '5')
    await user.click(screen.getByRole('button', { name: ar.purchases.form.saveDraft }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/r1'))
    expect(created).toBe(0)
    expect(patched).toEqual([
      {
        supplier_id: 's1',
        supplier_invoice_no: 'INV-77',
        supplier_invoice_date: null,
        received_on: '2026-12-01',
        discount: '10.00',
        tax: '0',
        note: null,
        lines: [
          { variant_id: 'v1', quantity: 3, unit_cost: '200.0000' },
          { variant_id: 'v2', quantity: 5, unit_cost: '200.0000' },
        ],
      },
    ])
  })

  it("shows each reopened line's shelf here and an archived product", async () => {
    showReceipt({
      ...draft,
      lines: [
        { ...draft.lines[0]!, location_here: 'رف ٣' },
        { ...draft.lines[1]!, product: { ...draft.lines[1]!.product, archived_at: '2026-12-02T10:00:00Z' } },
      ],
    })
    renderApp(<AppRoutes />, { route: '/purchases/r1/edit' })
    await screen.findByRole('heading', { level: 1, name: ar.purchases.form.editTitle })

    const first = screen.getByRole('listitem', { name: /راي بان RB5154/ })
    const second = screen.getByRole('listitem', { name: /أوكلي OX8046/ })
    expect(within(first!).getByText('رف ٣')).toBeTruthy()
    expect(within(first!).queryByText(ar.purchases.form.archived)).toBeNull()
    expect(within(second!).getByText(ar.purchases.form.archived)).toBeTruthy()
  })

  it('does not open a posted receipt for editing', async () => {
    showReceipt(receiptOf())
    renderApp(<AppRoutes />, { route: '/purchases/r1/edit' })
    expect(await screen.findByText(ar.purchases.form.notDraft)).toBeTruthy()
    expect(screen.queryByRole('button', { name: ar.purchases.form.saveDraft })).toBeNull()
  })
})
