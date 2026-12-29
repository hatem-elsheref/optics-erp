import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { ar } from '@/test/words'
import { csrf, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import {
  buyerMe,
  outstandingAre,
  paymentOf,
  receiptRow,
  showSupplier,
  statementIs,
  statementLine,
  supplierOf,
} from '@/test/suppliers'

const open = (tab = '') => renderApp(<AppRoutes />, { route: `/suppliers/s1${tab ? `?tab=${tab}` : ''}` })
const tab = (name: string) => screen.findByRole('tab', { name })

const downloaded: string[] = []

beforeEach(() => {
  server.use(csrf())
  signedIn(buyerMe())
  showSupplier()
  URL.createObjectURL = vi.fn(() => 'blob:statement')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloaded.push(this.download)
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  downloaded.length = 0
})

describe('supplier page', () => {
  it('has no back button: the breadcrumb leads to the suppliers and names this one', async () => {
    outstandingAre([], '0.00')
    open()

    const crumbs = within(await screen.findByRole('navigation', { name: ar.shell.breadcrumb }))
    const name = supplierOf().name
    expect((await crumbs.findByText(name)).closest('li')?.getAttribute('aria-current')).toBe('page')
    expect(crumbs.getByRole('link', { name: ar.nav.suppliers }).getAttribute('href')).toBe('/suppliers')
    expect(within(screen.getByRole('main')).queryByRole('link', { name: ar.nav.suppliers })).toBeNull()
  })

  it('claims no meaning for a balance that is not a number: "—", never "settled"', async () => {
    showSupplier(supplierOf({ balance: 'n/a' }))
    outstandingAre([], '0.00')
    open()

    expect(await screen.findByText(ar.suppliers.overview.details)).toBeTruthy()
    expect(screen.queryByText(ar.suppliers.overview.settledHint)).toBeNull()
  })

  it('shows the balance and the receipts still open; a fully returned one reads "returned"', async () => {
    outstandingAre(
      [
        receiptRow(),
        receiptRow({
          id: 'r2',
          number: 'GRN-MAA-2026-000002',
          payment_status: 'partial',
          paid: '100.00',
          left: '150.00',
          total: '250.00',
        }),
        receiptRow({
          id: 'r3',
          number: 'GRN-MAA-2026-000003',
          payment_status: 'paid',
          returned: '80.00',
          total: '80.00',
          left: '0.00',
        }),
      ],
      '1150.00',
    )
    open()

    expect(await screen.findByRole('heading', { level: 1, name: 'النور للبصريات' })).toBeTruthy()
    const table = await screen.findByRole('table', { name: ar.suppliers.overview.outstanding })
    const rows = within(table).getAllByRole('row')
    expect(within(rows[1]!).getByText(ar.receiptStates.unpaid)).toBeTruthy()
    expect(within(rows[2]!).getByText(ar.receiptStates.partial)).toBeTruthy()
    expect(within(rows[3]!).getByText(ar.receiptStates.returned)).toBeTruthy()
    expect(within(rows[3]!).queryByText(ar.receiptStates.paid)).toBeNull()
    expect(screen.getByText('1,150.00').getAttribute('dir')).toBe('ltr')
    expect(screen.getAllByText('1,250.00')[0]!.getAttribute('dir')).toBe('ltr')
  })

  it('draws the statement between its brought-forward and closing lines, and downloads it as CSV', async () => {
    statementIs(
      [
        statementLine(),
        statementLine({
          id: 'l2',
          type: 'payment',
          number: 'SP-MAA-2026-000001',
          credit: null,
          debit: '400.00',
          balance: '850.00',
        }),
      ],
      '250.00',
      '850.00',
    )
    const exported: string[] = []
    server.use(
      http.get(url('/api/suppliers/s1/statement/export'), ({ request }) => {
        exported.push(new URL(request.url).search)
        return new HttpResponse('a,b\n', { headers: { 'Content-Type': 'text/csv' } })
      }),
    )
    const { user } = open('statement')

    const table = await screen.findByRole('table', { name: ar.suppliers.page.tabs.statement })
    const rows = within(table).getAllByRole('row')
    expect(rows[1]!.textContent).toContain(ar.suppliers.statement.opening)
    expect(rows[1]!.textContent).toContain('250.00')
    expect(rows[2]!.textContent).toContain(ar.suppliers.statement.types.receipt)
    expect(rows[3]!.textContent).toContain(ar.suppliers.statement.types.payment)
    expect(within(rows[3]!).getByText('SP-MAA-2026-000001').getAttribute('dir')).toBe('ltr')
    expect(rows.at(-1)!.textContent).toContain(ar.suppliers.statement.closing)
    expect(rows.at(-1)!.textContent).toContain('850.00')

    await user.click(screen.getByRole('button', { name: ar.list.export }))
    await waitFor(() => expect(downloaded).toEqual(['statement-S-000001.csv']))
    expect(exported).toEqual([''])
  })

  it('shows purchases by month, and the last prices only to readers of costs', async () => {
    server.use(
      http.get(url('/api/suppliers/s1/purchases'), () =>
        paged([{ month: '2026-12', receipts: 3, quantity: 12, value: '4200.00' }]),
      ),
    )
    open('purchases')
    expect(await screen.findByText('4,200.00')).toBeTruthy()
    expect(await tab(ar.suppliers.page.tabs.prices)).toBeTruthy()
  })

  it('hides the prices tab and every action from someone who may only look', async () => {
    signedIn(buyerMe(['suppliers.view']))
    outstandingAre([])
    open()

    await screen.findByRole('heading', { level: 1, name: 'النور للبصريات' })
    expect(screen.queryByRole('tab', { name: ar.suppliers.page.tabs.prices })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.suppliers.overview.pay })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.suppliers.overview.opening })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.common.edit })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.suppliers.archive })).toBeNull()
  })

  it('lists payments and voids one of this branch with a reason', async () => {
    const voided: unknown[] = []
    server.use(
      http.get(url('/api/supplier-payments'), () =>
        paged([
          paymentOf(),
          paymentOf({ id: 'p2', number: 'SP-NSR-2026-000001', branch: { id: 'b2', name: 'مدينة نصر', code: 'NSR' } }),
        ]),
      ),
      http.post(url('/api/supplier-payments/p1/void'), async ({ request }) => {
        voided.push(await request.json())
        return HttpResponse.json({ data: paymentOf({ status: 'void' }) })
      }),
    )
    const { user } = open('payments')

    const other = (await screen.findByText('SP-NSR-2026-000001')).closest('tr')!
    expect(within(other).queryByRole('button')).toBeNull()
    const mine = screen.getByText('SP-MAA-2026-000001').closest('tr')!
    await user.click(within(mine).getByRole('button'))
    await user.click(await screen.findByRole('menuitem', { name: ar.suppliers.payments.void }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: ar.suppliers.payments.void }))
    expect(await within(dialog).findByText(ar.errors.required)).toBeTruthy()
    await user.type(within(dialog).getByLabelText(ar.suppliers.payments.reason), 'سُجّلت مرتين')
    await user.click(within(dialog).getByRole('button', { name: ar.suppliers.payments.void }))

    await waitFor(() => expect(voided).toEqual([{ reason: 'سُجّلت مرتين' }]))
  })
})

describe('opening balance', () => {
  it('is offered until set, and shows opening_already_set under the amount', async () => {
    outstandingAre([])
    const bodies: unknown[] = []
    server.use(
      http.post(url('/api/suppliers/s1/opening-balance'), async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json(
          { message: 'x', errors: { amount: [{ code: 'opening_already_set' }] } },
          { status: 422 },
        )
      }),
    )
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.suppliers.overview.opening }))
    const dialog = await screen.findByRole('dialog', { name: ar.suppliers.opening.title })
    await user.type(within(dialog).getByLabelText(ar.suppliers.opening.amount), '−٥٠٠')
    await user.click(within(dialog).getByRole('button', { name: ar.common.save }))

    expect(await within(dialog).findByText(ar.errors.opening_already_set)).toBeTruthy()
    expect(bodies).toEqual([{ amount: '-500', occurred_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }])
  })

  it('is not offered once set', async () => {
    showSupplier(supplierOf({ opening_balance_set: true }))
    outstandingAre([])
    open()

    expect(await screen.findByRole('button', { name: ar.suppliers.overview.pay })).toBeTruthy()
    expect(screen.queryByRole('button', { name: ar.suppliers.overview.opening })).toBeNull()
  })
})
