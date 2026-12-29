import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { csrf, makeMe, nasrCity, signedIn } from '@/test/me'
import { option, pick, picker } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { lookupAnswers, lookupOf } from '@/test/stock'
import { destinationsAre, transferOf, warehouse } from '@/test/transfers'
import { ar } from '@/test/words'

const words = ar.transfers.form
const open = () => renderApp(<AppRoutes />, { route: '/stock/transfers/new' })
const scanField = () => screen.findByPlaceholderText<HTMLInputElement>(ar.placeholders.scan)
const quantity = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^كمية راي بان RB5154/ })
const send = () => screen.getByRole('button', { name: words.send })

describe('sending a transfer', () => {
  let sent: { body: unknown; branch: string | null }[]

  beforeEach(() => {
    sent = []
    signedIn(makeMe({ permissions: ['products.view', 'stock.transfer'] }))
    destinationsAre(warehouse, { ...nasrCity, kind: 'shop' })
    lookupAnswers(lookupOf({ quantity_here: 5, location_here: 'رف A' }))
    server.use(
      csrf(),
      http.post(url('/api/stock/transfers'), async ({ request }) => {
        sent.push({ body: await request.json(), branch: request.headers.get('X-Branch-Id') })
        return HttpResponse.json({ data: transferOf() }, { status: 201 })
      }),
      http.get(url('/api/stock/transfers/t1'), () => HttpResponse.json({ data: transferOf() })),
    )
  })

  async function fill(user: ReturnType<typeof open>['user']) {
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))
    await pick(user, words.to, warehouse.name)
  }

  it('sends the scanned lines from the active branch to the branch picked', async () => {
    const { user, router } = open()
    await fill(user)
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('2'))
    expect(screen.getByText('رف A')).toBeTruthy()
    await user.click(send())

    await waitFor(() => expect(router.state.location.pathname).toBe('/stock/transfers/t1'))
    expect(sent).toEqual([
      {
        branch: 'b1',
        body: {
          to_branch_id: 'b3',
          note: null,
          lines: [{ variant_id: 'v1', quantity: 2 }],
          client_ref: expect.stringMatching(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/),
        },
      },
    ])
  })

  it('offers the other branches only, the warehouse marked', async () => {
    const { user } = open()
    await scanField()
    await user.click(picker(words.to))
    expect((await option(warehouse.name)).textContent).toContain(words.warehouse)
    expect(screen.queryByRole('option', { name: /المعادي/ })).toBeNull()
  })

  it('refuses more than the branch holds before asking, and puts the server’s refusals where they belong', async () => {
    server.use(
      http.post(url('/api/stock/transfers'), () =>
        HttpResponse.json(
          {
            message: 'no',
            errors: {
              to_branch_id: [{ code: 'same_branch' }],
              'lines.0.quantity': [{ code: 'stock_insufficient', params: { available: 1 } }],
            },
          },
          { status: 422 },
        ),
      ),
    )
    const { user } = open()
    await fill(user)
    await user.clear(quantity())
    await user.type(quantity(), '6')
    await user.click(send())
    const line = screen.getByRole('listitem', { name: /راي بان RB5154/ })
    expect(await within(line).findByText(ar.errors.stock_insufficient.replace('{{available}}', '5'))).toBeTruthy()

    await user.clear(quantity())
    await user.type(quantity(), '2')
    await user.click(send())
    expect(await within(line).findByText(ar.errors.stock_insufficient.replace('{{available}}', '1'))).toBeTruthy()
    expect(screen.getByText(ar.errors.same_branch)).toBeTruthy()
  })

  it('asks for a destination and at least one line', async () => {
    const { user } = open()
    await scanField()
    await user.click(send())
    expect(await screen.findByText(words.noLines)).toBeTruthy()
    expect(sent).toEqual([])
  })

  it('sends one transfer for two presses in the same moment', async () => {
    const { user } = open()
    await fill(user)
    await waitFor(() => expect(send().getAttribute('aria-disabled')).toBeNull())
    const form = send().closest('form')!

    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(sent).toHaveLength(1))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(sent).toHaveLength(1)
  })
})
