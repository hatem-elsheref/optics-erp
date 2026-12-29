import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { makeMe, signedIn } from '@/test/me'
import { listQuery, meta } from '@/test/paged'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { transferRowOf } from '@/test/transfers'
import { ar } from '@/test/words'

const words = ar.transfers
const open = (route = '/stock/transfers') => renderApp(<AppRoutes />, { route })
const table = () => screen.findByRole('table', { name: ar.nav.transfers })

describe('the transfers list', () => {
  let asked: Record<string, string>[]

  beforeEach(() => {
    asked = []
    signedIn(makeMe({ permissions: ['products.view'] }))
    server.use(
      http.get(url('/api/stock/transfers'), ({ request }) => {
        expect(request.headers.get('X-Branch-Id')).toBe('b1')
        asked.push(listQuery(request))
        const rows = [
          transferRowOf(),
          transferRowOf({
            id: 't2',
            number: 'TR-NSR-2026-000004',
            from_branch: { id: 'b2', name: 'مدينة نصر', code: 'NSR' },
            to_branch: { id: 'b1', name: 'المعادي', code: 'MAA' },
            status: 'received',
          }),
        ]
        return HttpResponse.json({ data: rows, meta: meta({ total: rows.length }) })
      }),
    )
  })

  it('shows both ways with the other branch, and no send without stock.transfer', async () => {
    open()
    const rows = within(await table())
    expect(rows.getByRole('link', { name: 'TR-MAA-2026-000001' }).getAttribute('href')).toBe('/stock/transfers/t1')
    expect(rows.getByText(words.statuses.sent)).toBeTruthy()
    expect(rows.getByText(words.statuses.received)).toBeTruthy()
    expect(rows.getAllByText('مدينة نصر', { selector: 'bdi' })).toHaveLength(2)
    expect(screen.queryByRole('link', { name: words.add })).toBeNull()
    expect(asked).toEqual([{}])
  })

  it('switches between incoming and outgoing, filters by status, and clears it', async () => {
    const { user, router } = open()
    await table()
    await user.click(screen.getByRole('radio', { name: words.ways.in }))
    await waitFor(() => expect(asked.at(-1)).toEqual({ direction: 'in' }))

    await pick(user, words.columns.status, words.statuses.sent)
    await waitFor(() => expect(asked.at(-1)).toEqual({ direction: 'in', status: 'sent' }))
    expect(router.state.location.search).toContain('status=sent')

    await user.click(screen.getByRole('button', { name: ar.list.clearFilters }))
    // The direction is a view, not a filter: it stays.
    await waitFor(() => expect(router.state.location.search).toBe('?direction=in'))
  })

  it('says "nothing yet" for an empty incoming view, and "no results" for a status, whose clear keeps the view', async () => {
    server.use(
      http.get(url('/api/stock/transfers'), ({ request }) => {
        asked.push(listQuery(request))
        return HttpResponse.json({ data: [], meta: meta({ total: 0 }) })
      }),
    )
    const { user, router } = open('/stock/transfers?direction=in')
    expect(await screen.findByText(words.empty)).toBeTruthy()
    expect(screen.queryByText(ar.list.noResults)).toBeNull()

    await pick(user, words.columns.status, words.statuses.sent)
    expect(await screen.findByText(ar.list.noResults)).toBeTruthy()
    const clears = screen.getAllByRole('button', { name: ar.list.clearFilters })
    await user.click(clears.at(-1)!)
    await waitFor(() => expect(router.state.location.search).toBe('?direction=in'))
    expect(await screen.findByText(words.empty)).toBeTruthy()
  })

  it('offers sending with stock.transfer', async () => {
    signedIn(makeMe({ permissions: ['stock.transfer'] }))
    open()
    await table()
    expect(screen.getByRole('link', { name: words.add }).getAttribute('href')).toBe('/stock/transfers/new')
  })
})
