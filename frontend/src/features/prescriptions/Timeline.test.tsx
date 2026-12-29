import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { counterMe, customerOf, showCustomer } from '@/test/customers'
import { csrf, inWarehouse, signedIn } from '@/test/me'
import { historyIs, recorderMe, rxItem, rxLine } from '@/test/prescriptions'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const tl = ar.prescriptions.timeline

const newest = rxItem({
  id: 'p3',
  number: 'RX-MAA-2026-000009',
  examined_on: '2026-12-20',
  source: 'external',
  examiner: null,
  doctor_name: 'د. هالة',
  corrects_id: 'p2',
  lines: [rxLine({ eye: 'od', sph: '-3.25', cyl: '-0.50', axis: 90 }), rxLine({ eye: 'os', sph: '0.00' })],
})
const corrected = rxItem({ id: 'p2', number: 'RX-MAA-2026-000008', examined_on: '2026-12-20', corrected_by: 'p3' })
const oldest = rxItem({ id: 'p1', number: 'RX-MAA-2026-000004', examined_on: '2026-11-02' })

const open = () => renderApp(<AppRoutes />, { route: '/customers/c1?tab=prescriptions' })
const card = async (number: string) => within(await screen.findByRole('article', { name: new RegExp(number) }))
const choose = (number: string) => screen.getByRole('checkbox', { name: tl.select.replace('{{number}}', number) })

/** The query of each compare asked for (answered with a failure: only the pair matters here). */
const compareAsks = () => {
  const asked: Record<string, string>[] = []
  server.use(
    http.get(url('/api/prescriptions/compare'), ({ request }) => {
      asked.push(Object.fromEntries(new URL(request.url).searchParams))
      return HttpResponse.json({ message: 'x', errors: {} }, { status: 500 })
    }),
  )
  return asked
}

beforeEach(() => {
  server.use(csrf())
  showCustomer(customerOf({ id: 'c1' }))
})

describe('the prescription timeline', () => {
  it('offers nothing to write in a warehouse, and still shows and prints the history', async () => {
    signedIn(inWarehouse(recorderMe()))
    historyIs(oldest)
    open()

    const old = await card('RX-MAA-2026-000004')
    expect(old.getByRole('link', { name: tl.print })).toBeTruthy()
    expect(old.queryByRole('link', { name: tl.correct })).toBeNull()
  })

  it('offers no first prescription in a warehouse', async () => {
    signedIn(inWarehouse(recorderMe()))
    historyIs()
    open()

    expect(await screen.findByText(tl.empty)).toBeTruthy()
    expect(screen.queryByRole('link', { name: tl.new })).toBeNull()
  })

  it('shows each prescription newest first with its values, source and correction marks', async () => {
    signedIn(recorderMe())
    historyIs(newest, corrected, oldest)
    open()

    const latest = await card('RX-MAA-2026-000009')
    const articles = screen.getAllByRole('article')
    expect(articles.map((item) => item.getAttribute('aria-label'))).toEqual([
      expect.stringContaining('000009'),
      expect.stringContaining('000008'),
      expect.stringContaining('000004'),
    ])
    expect(latest.getByText(tl.doctor.replace('{{name}}', 'د. هالة'))).toBeTruthy()
    expect(latest.getByText('\u22123.25')).toBeTruthy()
    expect(latest.getByText('PL')).toBeTruthy()
    expect(latest.getByText(tl.correction)).toBeTruthy()

    const old = await card('RX-MAA-2026-000008')
    expect(old.getByText(tl.corrected)).toBeTruthy()
    expect(old.getByRole('button', { name: tl.compareCorrection })).toBeTruthy()
    expect(old.queryByRole('link', { name: tl.correct })).toBeNull()
    // Still printable: the card it leads to is marked as corrected.
    expect(old.getByRole('link', { name: tl.print }).getAttribute('href')).toBe('/prescriptions/p2/print')

    expect(latest.getByRole('link', { name: tl.correct }).getAttribute('href')).toBe('/prescriptions/p3/correct')
    expect(latest.getByRole('link', { name: tl.print }).getAttribute('href')).toBe('/prescriptions/p3/print')
  })

  it('compares a correction with its original, and back, even when the other is on another page', async () => {
    signedIn(recorderMe())
    historyIs(newest)
    const asked = compareAsks()
    const { user } = open()
    await user.click((await card('RX-MAA-2026-000009')).getByRole('button', { name: tl.compareOriginal }))
    expect(await screen.findByRole('dialog', { name: ar.prescriptions.compare.title })).toBeTruthy()
    await waitFor(() => expect(asked[0]).toEqual({ a: 'p2', b: 'p3' }))
  })

  it('compares an original with its correction, the original first', async () => {
    signedIn(recorderMe())
    historyIs(corrected)
    const asked = compareAsks()
    const { user } = open()
    await user.click((await card('RX-MAA-2026-000008')).getByRole('button', { name: tl.compareCorrection }))
    expect(await screen.findByRole('dialog', { name: ar.prescriptions.compare.title })).toBeTruthy()
    await waitFor(() => expect(asked[0]).toEqual({ a: 'p2', b: 'p3' }))
  })

  it('offers no correction to someone who only views', async () => {
    signedIn(counterMe(['customers.view']))
    historyIs(oldest)
    open()
    const only = await card('RX-MAA-2026-000004')
    expect(only.queryByRole('link', { name: tl.correct })).toBeNull()
    expect(only.getByRole('link', { name: tl.print })).toBeTruthy()
  })

  it('says when there is none yet', async () => {
    signedIn(recorderMe())
    historyIs()
    open()
    expect(await screen.findByText(tl.empty)).toBeTruthy()
    const panel = within(screen.getByRole('tabpanel'))
    expect(panel.getByRole('link', { name: tl.new }).getAttribute('href')).toBe('/customers/c1/prescriptions/new')
  })

  it('offers no new prescription on an empty history to someone who only views', async () => {
    signedIn(counterMe(['customers.view']))
    historyIs()
    open()
    expect(await screen.findByText(tl.empty)).toBeTruthy()
    expect(within(screen.getByRole('tabpanel')).queryByRole('link', { name: tl.new })).toBeNull()
  })

  it('lays the values out left to right, as on paper', async () => {
    signedIn(recorderMe())
    historyIs(oldest)
    open()
    const only = await card('RX-MAA-2026-000004')
    expect(only.getByRole('table').getAttribute('dir')).toBe('ltr')
  })

  it('transposes a card for display only', async () => {
    signedIn(recorderMe())
    historyIs(oldest)
    const { user } = open()
    const only = await card('RX-MAA-2026-000004')
    expect(only.getByText('\u22122.00')).toBeTruthy()
    await user.click(only.getByRole('button', { name: tl.transpose }))
    expect(only.getByText('\u22122.50')).toBeTruthy()
    expect(only.getByText('+0.50')).toBeTruthy()
    expect(only.getByText('180°')).toBeTruthy()
  })

  it('compares two chosen prescriptions, older to newer, with the changes marked', async () => {
    signedIn(recorderMe())
    historyIs(newest, corrected, oldest)
    let asked: Record<string, string> = {}
    server.use(
      http.get(url('/api/prescriptions/compare'), ({ request }) => {
        asked = Object.fromEntries(new URL(request.url).searchParams)
        return HttpResponse.json({
          data: {
            a: oldest,
            b: newest,
            deltas: {
              od: {
                spectacle: { sph: '-1.25', cyl: '0.00', axis: '0', add: null },
                contact: { sph: null, cyl: null, axis: null, add: null },
              },
              os: {
                spectacle: { sph: '1.75', cyl: null, axis: null, add: null },
                contact: { sph: null, cyl: null, axis: null, add: null },
              },
            },
          },
        })
      }),
    )
    const { user } = open()
    await card('RX-MAA-2026-000009')

    expect(screen.queryByRole('button', { name: tl.compare })).toBeNull()
    await user.click(choose('RX-MAA-2026-000009'))
    expect(screen.getByText(tl.selected.replace('{{count}}', '1'))).toBeTruthy()
    expect(screen.getByRole('button', { name: tl.compare }).getAttribute('aria-disabled')).toBe('true')
    await user.click(choose('RX-MAA-2026-000004'))
    expect((choose('RX-MAA-2026-000008') as HTMLButtonElement).disabled).toBe(true)

    await user.click(screen.getByRole('button', { name: tl.compare }))
    const sheet = within(await screen.findByRole('dialog', { name: ar.prescriptions.compare.title }))
    await waitFor(() => expect(asked).toEqual({ a: 'p1', b: 'p3' }))
    expect(await sheet.findByText('\u22121.25')).toBeTruthy()
    expect(sheet.getByText('+1.75')).toBeTruthy()
    expect(sheet.getAllByText(ar.prescriptions.form.bigChange)).toHaveLength(2)
    expect(sheet.getByRole('table').getAttribute('dir')).toBe('ltr')

    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: tl.clear }))
    expect(choose('RX-MAA-2026-000004').getAttribute('aria-checked')).toBe('false')
  })
})
