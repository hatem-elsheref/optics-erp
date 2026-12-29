import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { csrf, signedIn } from '@/test/me'
import { costlessReceipt, receiptOf, returnOf, returnsAre, showReceipt } from '@/test/purchases'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { buyerMe } from '@/test/suppliers'
import { ar } from '@/test/words'
import { moneyHead } from '@/test/money'

const open = () => renderApp(<AppRoutes />, { route: '/purchases/r1' })
const heading = () => screen.findByRole('heading', { level: 1, name: /GRN-MAA-2026-000001/ })

describe('a receipt', () => {
  beforeEach(() => {
    signedIn(buyerMe())
    showReceipt(receiptOf())
    returnsAre()
    server.use(csrf())
  })

  it('has no back button: the breadcrumb leads to the purchases and names the receipt by its number', async () => {
    open()
    await heading()

    const crumbs = within(screen.getByRole('navigation', { name: ar.shell.breadcrumb }))
    const current = crumbs.getByText('GRN-MAA-2026-000001').closest('li')
    expect(current?.getAttribute('aria-current')).toBe('page')
    expect(crumbs.getByRole('link', { name: ar.nav.purchases }).getAttribute('href')).toBe('/purchases')
    expect(within(screen.getByRole('main')).queryByRole('link', { name: ar.nav.purchases })).toBeNull()
  })

  it('shows its lines with costs, and prints a label per unit received', async () => {
    const { user, router } = open()
    await heading()
    const table = screen.getByRole('table', { name: ar.purchases.view.lines })
    expect(within(table).getByRole('columnheader', { name: moneyHead(ar.purchases.view.unitCost) })).toBeTruthy()
    expect(within(table).getByText('600.00')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: ar.purchases.view.labels }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/labels'))
    expect(JSON.parse(sessionStorage.getItem('optics.labels.selection') ?? '')).toEqual({
      ids: ['v1', 'v2'],
      qty: [3, 2],
    })
  })

  it('has no cost columns and no writes for someone who only views suppliers', async () => {
    signedIn(buyerMe(['suppliers.view']))
    showReceipt(costlessReceipt())
    open()
    await heading()

    expect(screen.queryByRole('columnheader', { name: moneyHead(ar.purchases.view.unitCost) })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.purchases.view.void })).toBeNull()
    expect(screen.queryByRole('link', { name: ar.purchases.view.return })).toBeNull()
  })

  it('reads "returned" once everything came back, never "paid"', async () => {
    showReceipt(receiptOf({ payment_status: 'paid', returned: '1000.00', left: '0.00' }))
    returnsAre(returnOf({ total: '1000.00' }))
    open()
    await heading()

    expect(screen.getByText(ar.receiptStates.returned)).toBeTruthy()
    expect(screen.queryByText(ar.receiptStates.paid)).toBeNull()
    expect(await screen.findByRole('link', { name: 'SR-MAA-2026-000001' })).toBeTruthy()
    // A receipt with returns is not voided (receipt_has_returns): the button is not offered.
    expect(screen.queryByRole('button', { name: ar.purchases.view.void })).toBeNull()
  })

  it('voids with a reason, and a line short of stock says so on that line', async () => {
    const reasons: unknown[] = []
    server.use(
      http.post(url('/api/receipts/r1/void'), async ({ request }) => {
        reasons.push(await request.json())
        return HttpResponse.json(
          { message: 'no', errors: { 'lines.1.quantity': [{ code: 'stock_insufficient', params: { available: 1 } }] } },
          { status: 422 },
        )
      }),
    )
    const { user } = open()
    await heading()
    await user.click(screen.getByRole('button', { name: ar.purchases.view.void }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: ar.purchases.view.void }))
    expect(await within(dialog).findByText(ar.errors.required)).toBeTruthy()

    await user.type(within(dialog).getByRole('textbox', { name: ar.purchases.view.reason }), 'سُجّل مرتين')
    await user.click(within(dialog).getByRole('button', { name: ar.purchases.view.void }))

    await waitFor(() => expect(reasons).toEqual([{ reason: 'سُجّل مرتين' }]))
    const row = screen.getByRole('row', { name: /أوكلي OX8046/ })
    expect(await within(row).findByText('الكمية لا تكفي. المتاح: 1.')).toBeTruthy()
    expect(screen.getByRole('row', { name: /راي بان RB5154/ }).textContent).not.toContain('لا تكفي')
  })

  it('posts a draft from its page', async () => {
    showReceipt(receiptOf({ status: 'draft', number: null }))
    server.use(http.post(url('/api/receipts/r1/post'), () => HttpResponse.json({ data: receiptOf() })))
    const { user } = open()
    await screen.findByRole('heading', { level: 1, name: new RegExp(ar.purchases.view.draft) })
    await user.click(screen.getByRole('button', { name: ar.purchases.view.post }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: ar.purchases.view.post }))

    expect(await screen.findByText(/رُحّل الإذن/)).toBeTruthy()
  })

  it('offers no return once every unit went back', async () => {
    const receipt = receiptOf({ returned: '1000.00', left: '0.00', payment_status: 'paid' })
    showReceipt({ ...receipt, lines: receipt.lines.map((line) => ({ ...line, returned_quantity: line.quantity })) })
    open()
    await heading()
    expect(screen.queryByRole('link', { name: ar.purchases.view.return })).toBeNull()
    expect(screen.getByRole('button', { name: ar.purchases.view.labels })).toBeTruthy()
  })

  it('offers a return while some units are left', async () => {
    const receipt = receiptOf({ returned: '600.00', left: '400.00' })
    showReceipt({ ...receipt, lines: [{ ...receipt.lines[0]!, returned_quantity: 3 }, receipt.lines[1]!] })
    open()
    await heading()
    expect(screen.getByRole('link', { name: ar.purchases.view.return })).toBeTruthy()
  })
})
