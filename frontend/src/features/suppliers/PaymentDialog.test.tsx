import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { queryKeys } from '@/api/queryKeys'
import { AppRoutes } from '@/AppRoutes'
import { ar } from '@/test/words'
import { csrf, signedIn } from '@/test/me'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { buyerMe, outstandingAre, receiptRow, showSupplier, supplierOf } from '@/test/suppliers'

const first = receiptRow()
const SECOND = 'GRN-MAA-2026-000002'
const second = receiptRow({
  id: 'r2',
  number: SECOND,
  payment_status: 'partial',
  total: '400.00',
  paid: '150.00',
  left: '250.00',
})

/** Text fields on screen with no placeholder. */
const bare = (root: HTMLElement) =>
  [
    ...root.querySelectorAll<HTMLInputElement>(
      'input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea',
    ),
  ]
    .filter((field) => !field.placeholder.trim())
    .map((field) => field.name || field.id)

async function openSheet() {
  const app = renderApp(<AppRoutes />, { route: '/suppliers/s1' })
  await app.user.click(await screen.findByRole('button', { name: ar.suppliers.overview.pay }))
  const sheet = await screen.findByRole('dialog')
  return { ...app, sheet }
}

/** The sentence for `allocation_exceeds`, the amount as every figure is written and kept whole in Arabic. */
const exceeds = (left: string) => ar.errors.allocation_exceeds.replace('{{left}}', `\u2066${left}\u2069`)

const save = (sheet: HTMLElement) => within(sheet).getByRole('button', { name: ar.suppliers.payment.save })
const pickField = (sheet: HTMLElement, number: string) =>
  within(sheet).getByLabelText(ar.suppliers.payment.payFor.replace('{{number}}', number))

beforeEach(() => {
  server.use(csrf())
  signedIn(buyerMe())
  showSupplier()
  outstandingAre([first, second], '1250.00')
})

describe('payment sheet', () => {
  it('starts at what is owed, oldest first, and sends no allocations', async () => {
    const bodies: unknown[] = []
    const headers: (string | null)[] = []
    server.use(
      http.post(url('/api/supplier-payments'), async ({ request }) => {
        bodies.push(await request.json())
        headers.push(request.headers.get('X-Branch-Id'))
        return HttpResponse.json({ data: { id: 'p1' } }, { status: 201 })
      }),
    )
    const { user, sheet } = await openSheet()

    expect(within(sheet).getByLabelText(ar.suppliers.payment.amount)).toHaveProperty('value', '1250.00')
    expect(bare(sheet)).toEqual([])
    await user.click(save(sheet))
    // Twice quickly: still one payment (no idempotency key on the server).
    await user.click(save(sheet))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(headers).toEqual(['b1'])
    expect(bodies).toEqual([
      {
        supplier_id: 's1',
        amount: '1250.00',
        method: 'cash',
        paid_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        reference: null,
        cheque_no: null,
        cheque_due_on: null,
        note: null,
        client_ref: expect.stringMatching(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/),
      },
    ])
  })

  it('sends the same ref when a failed payment is tried again, and a new one for the next payment', async () => {
    const refs: string[] = []
    server.use(
      http.post(url('/api/supplier-payments'), async ({ request }) => {
        refs.push(((await request.json()) as { client_ref: string }).client_ref)
        return refs.length === 1
          ? HttpResponse.json({ message: 'down' }, { status: 500 })
          : HttpResponse.json({ data: { id: 'p1' } }, { status: 201 })
      }),
    )
    const { user, sheet } = await openSheet()
    await user.click(save(sheet))
    await waitFor(() => expect(refs).toHaveLength(1))
    await user.click(save(sheet))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(screen.getByRole('button', { name: ar.suppliers.overview.pay }))
    await user.click(save(await screen.findByRole('dialog')))
    await waitFor(() => expect(refs).toHaveLength(3))
    expect(refs[0]).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/)
    expect(refs[1]).toBe(refs[0])
    expect(refs[2]).not.toBe(refs[0])
  })

  it('asks a cheque for its number and due date', async () => {
    const { user, sheet } = await openSheet()

    await pick(user, ar.suppliers.payment.method, ar.paymentMethods.cheque, sheet)
    expect(bare(sheet)).toEqual([])
    await user.click(save(sheet))

    expect(await within(sheet).findAllByText(ar.errors.cheque_fields_required)).toHaveLength(2)
  })

  it('refuses a pick over what is left on its receipt, and picks that add up to more than the payment', async () => {
    const { user, sheet } = await openSheet()

    await user.click(within(sheet).getByRole('radio', { name: ar.suppliers.payment.modes.pick }))
    await user.type(pickField(sheet, SECOND), '300')
    await user.click(save(sheet))
    expect(await within(sheet).findByText(exceeds('250.00'))).toBeTruthy()

    const amount = within(sheet).getByLabelText(ar.suppliers.payment.amount)
    await user.clear(amount)
    await user.type(amount, '100')
    await user.clear(pickField(sheet, SECOND))
    await user.type(pickField(sheet, SECOND), '200')
    await user.click(save(sheet))
    expect(await within(sheet).findByText(ar.suppliers.payment.picksOverAmount)).toBeTruthy()
    expect(within(sheet).queryByText(exceeds('100.00'))).toBeNull()
  })

  it("puts the server's allocation_exceeds on the row it was sent from, and refreshes the account after a payment", async () => {
    let refused = false
    const bodies: unknown[] = []
    let reads = 0
    server.use(
      http.get(url('/api/suppliers/s1'), () => {
        reads++
        return HttpResponse.json({ data: supplierOf() })
      }),
      http.post(url('/api/supplier-payments'), async ({ request }) => {
        bodies.push(await request.json())
        if (refused) return HttpResponse.json({ data: { id: 'p1' } }, { status: 201 })
        refused = true
        return HttpResponse.json(
          {
            message: 'x',
            errors: { 'allocations.0.amount': [{ code: 'allocation_exceeds', params: { left: '90.00' } }] },
          },
          { status: 422 },
        )
      }),
    )
    const { user, sheet, client } = await openSheet()
    const before = reads
    // What a payment moves, read before it: the statement (shop-wide) and a branch's receipts list.
    const statement = queryKeys.suppliers.account('s1', 'statement', {})
    const receipts = queryKeys.branchDomain('receipts').list('b2', {})
    client.setQueryData(statement, { data: [] })
    client.setQueryData(receipts, { data: [] })

    await user.click(within(sheet).getByRole('radio', { name: ar.suppliers.payment.modes.pick }))
    await user.type(pickField(sheet, SECOND), '100')
    await user.click(save(sheet))

    const row = pickField(sheet, SECOND).closest('li')!
    expect(await within(row).findByText(exceeds('90.00'))).toBeTruthy()
    expect(bodies[0]).toMatchObject({ allocations: [{ receipt_id: 'r2', amount: '100' }] })

    await user.click(
      within(row).getByRole('button', { name: ar.suppliers.payment.fillFor.replace('{{number}}', SECOND) }),
    )
    await user.click(save(sheet))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bodies[1]).toMatchObject({ allocations: [{ receipt_id: 'r2', amount: '250.00' }] })
    await waitFor(() => expect(reads).toBeGreaterThan(before))
    expect(client.getQueryState(statement)?.isInvalidated).toBe(true)
    expect(client.getQueryState(receipts)?.isInvalidated).toBe(true)
  })

  it("says the server's picks-over-payment in the payment's words, not as one receipt overpaid", async () => {
    server.use(
      http.post(url('/api/supplier-payments'), () =>
        HttpResponse.json(
          { message: 'x', errors: { allocations: [{ code: 'allocation_exceeds', params: { left: '100.00' } }] } },
          { status: 422 },
        ),
      ),
    )
    const { user, sheet } = await openSheet()

    await user.click(within(sheet).getByRole('radio', { name: ar.suppliers.payment.modes.pick }))
    await user.type(pickField(sheet, SECOND), '50')
    await user.click(save(sheet))

    expect(await within(sheet).findByText(ar.suppliers.payment.picksOverAmount)).toBeTruthy()
    expect(within(sheet).queryByText(exceeds('100.00'))).toBeNull()
  })

  it('records an advance with an empty allocation list', async () => {
    const bodies: unknown[] = []
    server.use(
      http.post(url('/api/supplier-payments'), async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json({ data: { id: 'p1' } }, { status: 201 })
      }),
    )
    const { user, sheet } = await openSheet()

    await user.click(within(sheet).getByRole('radio', { name: ar.suppliers.payment.modes.advance }))
    await user.click(save(sheet))

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ allocations: [] })
  })
})
