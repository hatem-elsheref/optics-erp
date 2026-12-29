import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { cairoToday } from '@/lib/time'
import { stockMe } from '@/test/catalog'
import { csrf, signedIn } from '@/test/me'
import { picker, pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { lookupAnswers, lookupOf } from '@/test/stock'

const clerk = (extra: string[] = []) => stockMe(['products.view', 'stock.adjust', ...extra])
const open = () => renderApp(<AppRoutes />, { route: '/stock/adjustments/new' })
const scanField = () => screen.findByPlaceholderText<HTMLInputElement>(ar.placeholders.scan)
const name = 'راي بان RB5154'
const quantity = () => screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^كمية ${name}`) })
const costBox = () => screen.queryByRole<HTMLInputElement>('textbox', { name: new RegExp(`^تكلفة وحدة ${name}`) })
const save = () => screen.getByRole('button', { name: ar.adjustment.save })

const saved = {
  id: 'a1',
  number: 'ADJ-MAA-2026-000001',
  reason: 'count_correction',
  adjusted_on: '2026-12-29',
  note: null,
  user: { id: 'u1', name: 'منى' },
  branch: { id: 'b1', name: 'المعادي', code: 'MAA' },
  lines: [
    {
      id: 'l1',
      variant: { id: 'v1', sku: 'V-0000001', barcode: '2000000000015', label: 'Black' },
      product: { id: 'p1', code: 'P-2026-000001', name, kind: 'frame' },
      quantity: 2,
    },
  ],
  created_at: '2026-12-29T09:00:00+02:00',
}

describe('the adjustment page', () => {
  let posted: { body: unknown; branch: string | null }[]

  beforeEach(() => {
    posted = []
    signedIn(clerk())
    lookupAnswers(lookupOf())
    server.use(
      csrf(),
      http.post(url('/api/stock/adjustments'), async ({ request }) => {
        posted.push({ body: await request.json(), branch: request.headers.get('X-Branch-Id') })
        return HttpResponse.json({ data: saved }, { status: 201 })
      }),
      http.get(url('/api/stock/adjustments/a1'), () => HttpResponse.json({ data: saved })),
    )
  })

  it('makes one line of two scans of a barcode, saves it and shows the saved adjustment', async () => {
    const { user, router } = open()
    const field = await scanField()

    await user.type(field, '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))
    await user.type(field, '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('2'))
    expect(screen.getAllByRole('textbox', { name: /^كمية / })).toHaveLength(1)
    expect(document.activeElement).toBe(field)

    await user.click(save())

    await waitFor(() => expect(router.state.location.pathname).toBe('/stock/adjustments/a1'))
    expect(posted).toEqual([
      {
        branch: 'b1',
        body: {
          reason: 'count_correction',
          adjusted_on: cairoToday(),
          note: null,
          lines: [{ variant_id: 'v1', quantity: 2 }],
        },
      },
    ])
    expect(await within(screen.getByRole('main')).findByText(saved.number, { exact: false })).toBeTruthy()
  })

  it("shows the current branch's shelf beside a scanned line", async () => {
    lookupAnswers(lookupOf({ location_here: 'درج 3' }))
    const { user } = open()

    await user.type(await scanField(), '2000000000015{Enter}')

    const line = (await screen.findByRole('listitem', { name: new RegExp(name) })) as HTMLElement
    expect(within(line).getByText('درج 3')).toBeTruthy()
    expect(within(line).getByText(ar.stock.location)).toBeTruthy()
  })

  it('asks no cost and offers no opening or found without costs.view', async () => {
    const { user } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity()).toBeTruthy())
    expect(costBox()).toBeNull()

    await user.click(picker(ar.adjustment.reason))
    const offered = (await screen.findAllByRole('option')).map((item) => item.textContent)

    expect(offered).toEqual(
      expect.arrayContaining([ar.adjustment.reasons.count_correction, ar.adjustment.reasons.lost]),
    )
    expect(offered).not.toContain(ar.adjustment.reasons.opening)
    expect(offered).not.toContain(ar.adjustment.reasons.found)
  })

  it('asks a cost for what comes in, and requires it for opening stock', async () => {
    signedIn(clerk(['costs.view']))
    const { user } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(costBox()).toBeTruthy())

    // Going out carries the average: no cost.
    await user.clear(quantity())
    await user.type(quantity(), '-2')
    expect(costBox()).toBeNull()

    await pick(user, ar.adjustment.reason, ar.adjustment.reasons.opening)
    await user.clear(quantity())
    await user.type(quantity(), '3')
    await user.click(save())
    expect(await screen.findByText(ar.errors.required)).toBeTruthy()
    expect(posted).toEqual([])

    await user.type(costBox()!, '10.0049')
    // 3 × 10.0049 = 30.0147, rounded once.
    expect(screen.getAllByText('30.01').length).toBeGreaterThan(0)
    await user.click(save())

    await waitFor(() => expect(posted).toHaveLength(1))
    expect(posted[0]!.body).toMatchObject({
      reason: 'opening',
      lines: [{ variant_id: 'v1', quantity: 3, unit_cost: '10.0049' }],
    })
  })

  it('puts the server’s stock_insufficient on its line with what is there', async () => {
    server.use(
      http.post(url('/api/stock/adjustments'), () =>
        HttpResponse.json(
          {
            message: 'no',
            errors: { 'lines.0.quantity': [{ code: 'stock_insufficient', params: { available: 2 } }] },
          },
          { status: 422 },
        ),
      ),
    )
    const { user, router } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity()).toBeTruthy())
    await pick(user, ar.adjustment.reason, ar.adjustment.reasons.damaged)
    await user.clear(quantity())
    await user.type(quantity(), '5')

    await user.click(save())

    const line = await screen.findByRole('listitem', { name: new RegExp(name) })
    await waitFor(() => expect(within(line).getByText(/المتاح: 2/)).toBeTruthy())
    expect(quantity().getAttribute('aria-invalid')).toBe('true')
    expect(router.state.location.pathname).toBe('/stock/adjustments/new')
  })

  it('refuses to save nothing, and asks before leaving with lines', async () => {
    const { user, router } = open()
    await user.click(await screen.findByRole('button', { name: ar.adjustment.save }))
    expect(await screen.findByText(ar.adjustment.noLines)).toBeTruthy()

    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity()).toBeTruthy())
    await user.click(screen.getByRole('link', { name: ar.common.cancel }))

    expect(await screen.findByRole('alertdialog')).toBeTruthy()
    expect(router.state.location.pathname).toBe('/stock/adjustments/new')
  })

  it('waits for scans still being looked up before saving', async () => {
    let answer = () => {}
    const gate = new Promise<void>((resolve) => (answer = resolve))
    const { user } = open()
    const field = await scanField()
    await user.type(field, '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))
    server.use(
      http.get(url('/api/variants/lookup'), async () => {
        await gate
        return HttpResponse.json({ data: lookupOf() })
      }),
    )
    await user.type(field, '2000000000015{Enter}')

    expect(save().getAttribute('aria-disabled')).toBe('true')
    expect(save().getAttribute('aria-busy')).toBe('true')
    await user.click(save())
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(posted).toEqual([])

    answer()
    await waitFor(() => expect(save().getAttribute('aria-disabled')).toBeNull())
    expect(quantity().value).toBe('2')
    await user.click(save())

    await waitFor(() => expect(posted).toHaveLength(1))
    expect(posted[0]!.body).toMatchObject({ lines: [{ variant_id: 'v1', quantity: 2 }] })
  })

  it('is closed to someone without stock.adjust', async () => {
    signedIn(stockMe(['products.view']))
    open()
    expect((await screen.findByRole('heading', { level: 1 })).textContent).not.toBe(ar.adjustment.title)
  })
})
