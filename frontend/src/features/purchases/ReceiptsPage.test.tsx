import { screen } from '@testing-library/react'
import { http } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { maadi, makeMe, nasrCity, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { returnOf, returnsAre } from '@/test/purchases'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { buyerMe, listSuppliers, receiptRow, supplierOf } from '@/test/suppliers'
import { ar } from '@/test/words'

describe('the purchases list', () => {
  let asked: URLSearchParams[]

  beforeEach(() => {
    asked = []
    signedIn(buyerMe())
    listSuppliers(supplierOf())
    returnsAre(returnOf())
    server.use(
      http.get(url('/api/receipts'), ({ request }) => {
        asked.push(new URL(request.url).searchParams)
        return paged([
          receiptRow(),
          receiptRow({ id: 'r2', number: 'GRN-MAA-2026-000002', payment_status: 'paid', returned: '1000.00' }),
          receiptRow({ id: 'r3', number: null, status: 'draft' }),
        ])
      }),
    )
  })

  it('lists the branch receipts with their state, a returned one never "paid"', async () => {
    signedIn({ ...buyerMe(), branches: [maadi] })
    renderApp(<AppRoutes />, { route: '/purchases' })

    expect(await screen.findByRole('heading', { level: 1, name: ar.nav.purchases })).toBeTruthy()
    expect(await screen.findByText('GRN-MAA-2026-000001')).toBeTruthy()
    expect(screen.getByText(ar.receiptStates.returned)).toBeTruthy()
    expect(screen.queryByText(ar.receiptStates.paid)).toBeNull()
    expect(screen.getAllByText(ar.purchases.statuses.draft).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: ar.purchases.add })).toBeTruthy()
    // One branch: nothing to reach beyond it.
    expect(screen.queryByRole('button', { name: new RegExp(ar.purchases.reach) })).toBeNull()
  })

  it('reaches every allowed branch for someone with several', async () => {
    signedIn(makeMe({ permissions: ['suppliers.view'], branches: [maadi, nasrCity] }))
    const { user } = renderApp(<AppRoutes />, { route: '/purchases?all_branches=1' })

    await screen.findByText('GRN-MAA-2026-000001')
    expect(asked.at(-1)?.get('all_branches')).toBe('1')
    expect(screen.getByRole('columnheader', { name: ar.purchases.columns.branch })).toBeTruthy()
    expect(screen.queryByRole('link', { name: ar.purchases.add })).toBeNull()

    await user.click(screen.getByRole('radio', { name: ar.purchases.tabs.returns }))
    expect(await screen.findByText('SR-MAA-2026-000001')).toBeTruthy()
  })

  it('is closed to someone with neither right', async () => {
    signedIn(makeMe({ permissions: ['products.view'] }))
    renderApp(<AppRoutes />, { route: '/purchases' })
    expect(await screen.findByText(ar.errorPages.forbidden.title)).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 1, name: ar.nav.purchases })).toBeNull()
  })

  it('offers no new receipt to purchases.manage without suppliers.view', async () => {
    signedIn(makeMe({ permissions: ['purchases.manage'], branches: [maadi] }))
    renderApp(<AppRoutes />, { route: '/purchases' })

    await screen.findByText('GRN-MAA-2026-000001')
    expect(screen.queryByRole('link', { name: ar.purchases.add })).toBeNull()
  })
})
