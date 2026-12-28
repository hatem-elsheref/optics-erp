import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { stockMe } from '@/test/catalog'
import { signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { lookupOf } from '@/test/stock'
import type { VariantLookup } from '@/lib/variants'

const frame = lookupOf()
const lens = lookupOf({
  id: 'v2',
  label: 'SPH -2.00 CYL -0.50 AXIS 90',
  barcode: '12345678',
  price: '900.00',
  product: { id: 'p2', name: 'عدسة شهرية', kind: 'contact_lens', brand: null },
})

/** `GET /api/variants?ids=` knows these; unknown ids are left out. */
const variantsAnswer = (...variants: VariantLookup[]) => {
  const asked: string[][] = []
  server.use(
    http.get(url('/api/variants'), ({ request }) => {
      const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',')
      asked.push(ids)
      return HttpResponse.json({ data: variants.filter((variant) => ids.includes(variant.id)) })
    }),
  )
  return asked
}

const open = (query: string) => renderApp(<AppRoutes />, { route: `/labels?${query}` })
/** The page's own `@page` rule (the toaster adds styles of its own). */
const pageCss = () =>
  [...document.querySelectorAll('style')].map((s) => s.textContent).find((css) => css?.startsWith('@page'))
const labels = () => screen.queryAllByRole('article')
const printButton = () => screen.getByRole('button', { name: ar.labels.print })
const quantity = (name: RegExp) => screen.getByRole('textbox', { name })

describe('the labels page', () => {
  beforeEach(() => signedIn(stockMe()))

  it('prints as many labels as each quantity says, asking once', async () => {
    const asked = variantsAnswer(frame, lens)
    open('variants=v1,v2&qty=3,2')

    await screen.findByRole('button', { name: ar.labels.print })
    await screen.findAllByRole('article')
    expect(labels()).toHaveLength(5)
    expect(asked).toEqual([['v1', 'v2']])
    const first = within(labels()[0]!)
    expect(first.getByText('راي بان RB5154 · Ray-Ban')).toBeTruthy()
    expect(first.getByText('1,250.00')).toBeTruthy()
    // VAT is said on the A4 sheet only: a thermal label has no room.
    expect(screen.queryByText(ar.labels.vatIncluded)).toBeNull()
    expect(pageCss()).toContain('38mm 25mm')
  })

  it('draws an EAN-13 barcode as SVG with its digits, and CODE128 for another code', async () => {
    variantsAnswer(frame, lens)
    open('variants=v1,v2&qty=1,1')

    const ean = await screen.findByRole('img', { name: '2000000000015' })
    expect(ean.tagName.toLowerCase()).toBe('svg')
    expect(ean.getAttribute('data-format')).toBe('EAN13')
    expect(ean.querySelectorAll('rect').length).toBeGreaterThan(20)
    expect(within(labels()[0]!).getByText('2000000000015')).toBeTruthy()
    const other = screen.getByRole('img', { name: '12345678' })
    expect(other.getAttribute('data-format')).toBe('CODE128')
    expect(other.querySelectorAll('rect').length).toBeGreaterThan(10)
  })

  it('writes a power with a real minus, left to right', async () => {
    variantsAnswer(lens)
    open('variants=v2&qty=1')

    const power = await within(await screen.findByRole('article')).findByText('SPH −2.00 CYL −0.50 AXIS 90')
    expect(power.getAttribute('dir')).toBe('ltr')
  })

  it('lays 65 slots on each A4 page, with VAT, and remembers the choice', async () => {
    variantsAnswer(frame)
    const { user, unmount } = open('variants=v1&qty=66')
    await screen.findAllByRole('article')

    await user.click(screen.getByRole('radio', { name: ar.labels.a4 }))

    const pages = screen.getAllByRole('list', { name: /صفحة/ })
    expect(pages).toHaveLength(2)
    for (const page of pages) expect(within(page).getAllByRole('listitem')).toHaveLength(65)
    expect(labels()).toHaveLength(66)
    expect(screen.getAllByText(ar.labels.vatIncluded)).toHaveLength(66)
    expect(pageCss()).toContain('A4')

    unmount()
    open('variants=v1&qty=1')
    await screen.findByRole('article')
    expect(screen.getByRole('radio', { name: ar.labels.a4 }).getAttribute('aria-checked')).toBe('true')
  })

  it('takes new quantities before printing; 0 leaves a variant out', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    variantsAnswer(frame, lens)
    const { user } = open('variants=v1,v2&qty=1,1')
    await screen.findAllByRole('article')

    await user.clear(quantity(/RB5154/))
    await user.type(quantity(/RB5154/), '٤')
    expect(labels()).toHaveLength(5)
    await user.clear(quantity(/عدسة/))
    expect(labels()).toHaveLength(4)

    await user.click(printButton())
    expect(print).toHaveBeenCalledOnce()

    await user.clear(quantity(/RB5154/))
    expect(labels()).toHaveLength(0)
    await user.click(printButton())
    expect(print).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
  })

  it('leaves archived variants and ones without a barcode out, and says so', async () => {
    variantsAnswer(
      frame,
      { ...lens, archived_at: '2026-12-01T10:00:00+02:00' },
      lookupOf({ id: 'v3', barcode: null, barcode_source: null }),
    )
    open('variants=v1,v2,v3&qty=1,1,1')

    await screen.findByRole('article')
    expect(labels()).toHaveLength(1)
    expect(screen.getByText(ar.labels.archivedLeftOut.replace('{{n}}', '1'))).toBeTruthy()
    expect(screen.getByText(ar.labels.noBarcodeLeftOut.replace('{{n}}', '1'))).toBeTruthy()
  })

  it('asks for more than 200 variants in blocks of 200', async () => {
    const asked = variantsAnswer(frame)
    open(`variants=${['v1', ...Array.from({ length: 200 }, (_, i) => `x${i}`)].join(',')}`)

    await screen.findByRole('article')
    expect(asked.map((ids) => ids.length)).toEqual([200, 1])
  })

  it('leaves out the variants of an archived product, counted as archived', async () => {
    variantsAnswer(frame, { ...lens, product: { ...lens.product, archived_at: '2026-12-01T10:00:00+02:00' } })
    open('variants=v1,v2&qty=1,1')

    await screen.findByRole('article')
    expect(labels()).toHaveLength(1)
    expect(screen.getByText(ar.labels.archivedLeftOut.replace('{{n}}', '1'))).toBeTruthy()
  })

  it('takes the selection kept for this tab, unless the address names one', async () => {
    sessionStorage.setItem('optics.labels.selection', JSON.stringify({ ids: ['v1', 'v2'], qty: [2, 1] }))
    const asked = variantsAnswer(frame, lens)
    const { unmount } = open('')

    await screen.findAllByRole('article')
    expect(labels()).toHaveLength(3)
    expect(asked).toEqual([['v1', 'v2']])

    unmount()
    open('variants=v2&qty=1')
    await screen.findByRole('article')
    expect(labels()).toHaveLength(1)
  })

  it.each(['{not json', '{"ids":"v1"}', 'null'])('ignores a kept selection it cannot read (%s)', async (kept) => {
    sessionStorage.setItem('optics.labels.selection', kept)
    open('')

    expect(await screen.findByText(ar.labels.empty)).toBeTruthy()
  })

  it('keeps the labels it has when asking again fails', async () => {
    variantsAnswer(frame)
    const { client } = open('variants=v1&qty=1')
    await screen.findByRole('article')

    server.use(http.get(url('/api/variants'), () => HttpResponse.json({ message: 'no' }, { status: 500 })))
    await act(() => client.refetchQueries())

    expect(labels()).toHaveLength(1)
    expect(screen.queryByText(ar.errors.unknown)).toBeNull()
  })

  it('says why when there is nothing to show', async () => {
    server.use(http.get(url('/api/variants'), () => HttpResponse.json({ message: 'no' }, { status: 500 })))
    open('variants=v1&qty=1')

    expect(await screen.findByText(ar.errors.unknown)).toBeTruthy()
  })

  it('says there is nothing to print when nothing was chosen', async () => {
    open('')

    expect(await screen.findByText(ar.labels.empty)).toBeTruthy()
  })
})
