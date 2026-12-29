import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { cairoToday } from '@/lib/time'
import { csrf, signedIn } from '@/test/me'
import { pick } from '@/test/pick'
import { lastPricesAre, receiptOf, returnsAre } from '@/test/purchases'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { lookupAnswers, lookupOf } from '@/test/stock'
import { buyerMe, listSuppliers, supplierOf } from '@/test/suppliers'
import { ar } from '@/test/words'

const name = 'راي بان RB5154'
const open = () => renderApp(<AppRoutes />, { route: '/purchases/new' })
const scanField = () => screen.findByPlaceholderText<HTMLInputElement>(ar.placeholders.scan)
const quantity = () => screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^كمية ${name}`) })
const cost = () => screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^تكلفة وحدة ${name}`) })
const post = () => screen.getByRole('button', { name: ar.purchases.form.post })
const saveDraft = () => screen.getByRole('button', { name: ar.purchases.form.saveDraft })
const posted = receiptOf()

describe('the new receipt form', () => {
  let saved: unknown[]
  let posts: string[]

  beforeEach(() => {
    saved = []
    posts = []
    signedIn(buyerMe())
    listSuppliers(supplierOf())
    lookupAnswers(lookupOf({ location_here: 'A-3' }))
    lastPricesAre({ variant_id: 'v1', last_unit_cost: '200.0000', last_received_on: '2026-11-20' })
    returnsAre()
    server.use(
      csrf(),
      http.post(url('/api/receipts'), async ({ request }) => {
        saved.push(await request.json())
        return HttpResponse.json({ data: { ...posted, status: 'draft', number: null } }, { status: 201 })
      }),
      http.post(url('/api/receipts/r1/post'), ({ request }) => {
        posts.push(request.headers.get('X-Branch-Id') ?? '')
        return HttpResponse.json({ data: posted })
      }),
      http.get(url('/api/receipts/r1'), () => HttpResponse.json({ data: posted })),
    )
  })

  it('adds one line per item, starts it at the last price, totals with discount and tax, and posts', async () => {
    const { user, router } = open()
    await scanField()
    await pick(user, ar.purchases.form.supplier, 'النور للبصريات')
    const field = await scanField()

    await user.type(field, '2000000000015{Enter}')
    await waitFor(() => expect(cost().value).toBe('200.0000'))
    await user.type(field, '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('2'))
    expect(screen.getAllByRole('textbox', { name: /^كمية / })).toHaveLength(1)
    expect(screen.getByText('A-3')).toBeTruthy()
    expect(screen.getByText(/آخر سعر من المورد/)).toBeTruthy()

    await user.type(screen.getByRole('textbox', { name: ar.purchases.form.discount }), '50')
    await user.type(screen.getByRole('textbox', { name: ar.purchases.form.tax }), '49.5')
    // 2 × 200 = 400, − 50 + 49.50 = 399.50
    const total = screen.getByText(ar.purchases.form.total).parentElement!
    expect(within(total).getByText('399.50')).toBeTruthy()

    await user.click(post())

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/r1'))
    expect(saved).toEqual([
      {
        supplier_id: 's1',
        supplier_invoice_no: null,
        supplier_invoice_date: null,
        received_on: cairoToday(),
        discount: '50',
        tax: '49.5',
        note: null,
        lines: [{ variant_id: 'v1', quantity: 2, unit_cost: '200.0000' }],
      },
    ])
    expect(posts).toEqual(['b1'])
    expect(await screen.findByRole('heading', { level: 1, name: /GRN-MAA-2026-000001/ })).toBeTruthy()
  })

  it('keeps a cost typed before the last price comes, and saves a draft with Enter', async () => {
    const { user, router } = open()
    await scanField()
    await pick(user, ar.purchases.form.supplier, 'النور للبصريات')
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(cost().value).toBe('200.0000'))
    await user.clear(cost())
    await user.type(cost(), '180{Enter}')

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/r1'))
    expect(saved).toMatchObject([{ lines: [{ unit_cost: '180' }] }])
    expect(posts).toEqual([])
  })

  it('puts a server error of a line under that line', async () => {
    server.use(
      http.post(url('/api/receipts'), () =>
        HttpResponse.json(
          { message: 'no', errors: { 'lines.0.variant_id': [{ code: 'variant_archived' }] } },
          { status: 422 },
        ),
      ),
    )
    const { user } = open()
    await scanField()
    await pick(user, ar.purchases.form.supplier, 'النور للبصريات')
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(cost().value).toBe('200.0000'))
    await user.click(saveDraft())

    const line = screen.getByRole('listitem', { name: new RegExp(name) })
    expect(await within(line).findByText(ar.errors.variant_archived)).toBeTruthy()
  })

  it('waits for scans still being looked up before saving', async () => {
    let answer = () => {}
    const gate = new Promise<void>((resolve) => (answer = resolve))
    const { user } = open()
    await scanField()
    await pick(user, ar.purchases.form.supplier, 'النور للبصريات')
    const field = await scanField()
    await user.type(field, '2000000000015{Enter}')
    await waitFor(() => expect(cost().value).toBe('200.0000'))
    server.use(
      http.get(url('/api/variants/lookup'), async () => {
        await gate
        return HttpResponse.json({ data: lookupOf() })
      }),
    )
    await user.type(field, '2000000000015{Enter}')

    expect(saveDraft().getAttribute('aria-disabled')).toBe('true')
    await user.click(saveDraft())
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(saved).toEqual([])

    answer()
    await waitFor(() => expect(saveDraft().getAttribute('aria-disabled')).toBeNull())
    await user.click(saveDraft())
    await waitFor(() => expect(saved).toMatchObject([{ lines: [{ quantity: 2 }] }]))
  })

  it('offers to add an unknown barcode with products.manage, the draft kept', async () => {
    signedIn(buyerMe(['suppliers.view', 'purchases.manage', 'products.manage']))
    const { user } = open()
    await user.type(await scanField(), '6221234567890{Enter}')

    const dialog = await screen.findByRole('dialog', { name: ar.purchases.unknown.title })
    const add = within(dialog).getByRole('link', { name: ar.purchases.unknown.newProduct })
    expect(add.getAttribute('href')).toBe('/products/new?barcode=6221234567890')
    expect(add.getAttribute('target')).toBe('_blank')
  })

  it('says who can add an unknown barcode without products.manage', async () => {
    const { user } = open()
    await user.type(await scanField(), '6221234567890{Enter}')

    expect(await screen.findByText(/إضافة الأصناف لمن لديه صلاحية/)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('reads a quantity typed in Arabic digits before a repeat scan adds one', async () => {
    const { user } = open()
    const field = await scanField()
    await user.type(field, '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))
    await user.clear(quantity())
    await user.type(quantity(), '٣')
    await user.type(field, '2000000000015{Enter}')

    await waitFor(() => expect(quantity().value).toBe('4'))
  })

  it('sends one save for two presses in the same moment', async () => {
    const { user } = open()
    await scanField()
    await pick(user, ar.purchases.form.supplier, 'النور للبصريات')
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(cost().value).toBe('200.0000'))
    // A press while the scan is still settling is held back on purpose (busy): wait for it to be free.
    await waitFor(() => expect(saveDraft().getAttribute('aria-disabled')).toBeNull())
    const form = saveDraft().closest('form')!

    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(saved).toHaveLength(1))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(saved).toHaveLength(1)
  })

  it('after a refused post, a retry replaces the saved draft instead of making another', async () => {
    const patched: unknown[] = []
    let refuse = true
    server.use(
      http.post(url('/api/receipts/r1/post'), () => {
        if (refuse) {
          refuse = false
          return HttpResponse.json(
            { message: 'no', errors: { 'lines.0.variant_id': [{ code: 'variant_archived' }] } },
            { status: 422 },
          )
        }
        posts.push('b1')
        return HttpResponse.json({ data: posted })
      }),
      http.patch(url('/api/receipts/r1'), async ({ request }) => {
        patched.push(await request.json())
        return HttpResponse.json({ data: { ...posted, status: 'draft', number: null } })
      }),
    )
    const { user, router } = open()
    await scanField()
    await pick(user, ar.purchases.form.supplier, 'النور للبصريات')
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(cost().value).toBe('200.0000'))

    await user.click(post())
    const line = screen.getByRole('listitem', { name: new RegExp(name) })
    expect(await within(line).findByText(ar.errors.variant_archived)).toBeTruthy()
    expect(router.state.location.pathname).toBe('/purchases/new')

    await user.click(post())

    await waitFor(() => expect(router.state.location.pathname).toBe('/purchases/r1'))
    expect(saved).toHaveLength(1)
    expect(patched).toMatchObject([{ supplier_id: 's1', lines: [{ variant_id: 'v1', quantity: 1 }] }])
    expect(posts).toEqual(['b1'])
  })

  it('is closed to purchases.manage without suppliers.view', async () => {
    signedIn(buyerMe(['purchases.manage']))
    open()
    expect(await screen.findByText(ar.errorPages.forbidden.title)).toBeTruthy()
  })
})
