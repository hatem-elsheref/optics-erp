import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { customerOf, showCustomer } from '@/test/customers'
import { signedIn } from '@/test/me'
import { recorderMe, rxFull, rxLine, showPrescription } from '@/test/prescriptions'
import { renderApp } from '@/test/render'

const p = ar.prescriptions.print

beforeEach(() => {
  signedIn(recorderMe())
  showCustomer(customerOf({ id: 'c1', name: 'أحمد محمود', code: 'C-2026-000001', age: 41 }))
})

// happy-dom has no print dialog: each test that prints puts a spy in its place.
afterEach(() => {
  Reflect.deleteProperty(window, 'print')
})

describe('the exam card', () => {
  it('shows everything on the card, without the app around it', async () => {
    showPrescription(
      rxFull({
        id: 'p1',
        purpose: ['distance', 'near'],
        notes: 'يفضّل عدسات خفيفة',
        lines: [
          rxLine({ eye: 'od', sph: '-2.00', cyl: '-0.50', axis: 90, add: '1.50' }),
          rxLine({ eye: 'os', sph: '0.00' }),
        ],
      }),
    )
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })

    const card = within(await screen.findByRole('article', { name: p.title }))
    expect(card.getByText('محل')).toBeTruthy()
    expect(card.getByText('المعادي')).toBeTruthy()
    expect(card.getByText('RX-MAA-2026-000004')).toBeTruthy()
    expect(card.getByText('أحمد محمود')).toBeTruthy()
    expect(card.getByText('C-2026-000001')).toBeTruthy()
    expect(await card.findByText(p.ageNow.replace('{{age}}', '41 سنة'))).toBeTruthy()
    expect(card.getByText('د. سامي')).toBeTruthy()
    expect(card.getByText('\u22122.00')).toBeTruthy()
    expect(card.getByText('PL')).toBeTruthy()
    expect(card.getByText('+1.50')).toBeTruthy()
    expect(card.getByText('63.0')).toBeTruthy()
    expect(card.getByText(`${ar.prescriptions.purposes.distance}، ${ar.prescriptions.purposes.near}`)).toBeTruthy()
    expect(card.getByText('2 نوفمبر 2027')).toBeTruthy()
    expect(card.getByText('يفضّل عدسات خفيفة')).toBeTruthy()

    const qr = card.getByRole('img', { name: p.qr.replace('{{code}}', 'C-2026-000001') })
    expect(qr.tagName.toLowerCase()).toBe('svg')
    expect(qr.querySelector('path')?.getAttribute('d')?.length).toBeGreaterThan(100)

    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.getByRole('button', { name: p.print })).toBeTruthy()
  })

  it('writes every value left to right, the sign first, under its own heading', async () => {
    showPrescription(
      rxFull({
        id: 'p1',
        lines: [
          rxLine({ eye: 'od', sph: '-2.75', cyl: '-0.75', axis: 90, add: '1.25', va: '6/6', pd: '31.5' }),
          rxLine({ eye: 'os', sph: '-2.00', add: '1.25', va: '6/9', pd: '32.0' }),
        ],
      }),
    )
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })
    const card = within(await screen.findByRole('article', { name: p.title }))
    const table = card.getByRole('table')
    expect(table.getAttribute('dir')).toBe('ltr')

    const value = within(table).getByText('\u22122.75')
    expect(value.textContent!.startsWith('\u2212')).toBe(true)
    const heads = [...table.querySelectorAll('thead th')]
    const alignOf = (element: Element) => /text-(start|end|center)/.exec(element.className)?.[0]
    for (const [text, heading] of [
      ['\u22122.75', 'SPH'],
      ['90°', 'AXIS'],
      ['6/6', ar.prescriptions.values.va],
      ['31.5', 'PD'],
    ] as const) {
      const cell = within(table).getByText(text).closest('td')!
      const head = heads[[...cell.parentElement!.children].indexOf(cell)]!
      expect(head.textContent).toBe(heading)
      expect(alignOf(head)).toBe(alignOf(cell))
    }
  })

  it('marks a corrected card, on paper too, with the prescription that replaced it', async () => {
    showPrescription(rxFull({ id: 'p1', corrected_by: { id: 'p2', number: 'RX-MAA-2026-000005' } }))
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })
    const article = await screen.findByRole('article', { name: p.title })
    const banner = within(article).getByRole('note')
    expect(banner.textContent).toBe(p.correctedBanner.replace('{{number}}', '\u2068RX-MAA-2026-000005\u2069'))
    expect(banner.closest('[data-print="hide"]')).toBeNull()
    expect(within(article).queryByText(/RX-MAA-2026-000004.*تصحيح/)).toBeNull()
  })

  it('says which prescription a correction corrects', async () => {
    showPrescription(
      rxFull({
        id: 'p2',
        number: 'RX-MAA-2026-000005',
        corrects_id: 'p1',
        corrects: { id: 'p1', number: 'RX-MAA-2026-000004' },
      }),
    )
    renderApp(<AppRoutes />, { route: '/prescriptions/p2/print' })
    const card = within(await screen.findByRole('article', { name: p.title }))
    expect(card.getByText(p.corrects.replace('{{number}}', '\u2068RX-MAA-2026-000004\u2069'))).toBeTruthy()
    expect(card.queryByRole('note')).toBeNull()
  })

  it('gives the age on the exam date, not today', async () => {
    showCustomer(customerOf({ id: 'c1', name: 'أحمد محمود', birth_date: '1985-11-03', age: 41 }))
    showPrescription(rxFull({ id: 'p1', examined_on: '2026-11-02' }))
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })
    const card = within(await screen.findByRole('article', { name: p.title }))
    expect(await card.findByText('40 سنة')).toBeTruthy()
    expect(card.queryByText(/41/)).toBeNull()
  })

  it('marks an age from an estimated birth date as approximate', async () => {
    showCustomer(customerOf({ id: 'c1', birth_date: '1992-01-01', birth_date_estimated: true, age: 34 }))
    showPrescription(rxFull({ id: 'p1', examined_on: '2026-11-02' }))
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })
    const card = within(await screen.findByRole('article', { name: p.title }))
    expect(await card.findByText(p.yearsApprox.replace('{{count}}', '34'))).toBeTruthy()
  })

  it("says the age is today's when the birth date is not known", async () => {
    showPrescription(rxFull({ id: 'p1' }))
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })
    const card = within(await screen.findByRole('article', { name: p.title }))
    expect(await card.findByText(p.ageNow.replace('{{age}}', '41 سنة'))).toBeTruthy()
  })

  it('leaves values not given empty on paper, with a word for screen readers', async () => {
    showPrescription(rxFull({ id: 'p1', lines: [rxLine({ eye: 'od', sph: '-2.00', cyl: '-0.50', axis: 90 })] }))
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })
    const table = within(await screen.findByRole('article', { name: p.title })).getByRole('table')
    expect(table.textContent).not.toMatch(/[—–-]/)
    const os = within(table).getByRole('row', { name: new RegExp(ar.prescriptions.eyesShort.os) })
    const cells = within(os).getAllByRole('cell')
    expect(cells.map((cell) => cell.textContent)).toEqual(cells.map(() => ar.common.empty))
    for (const cell of cells) expect(cell.firstElementChild!.className).toContain('sr-only')
  })

  it('names the doctor and clinic of an outside prescription', async () => {
    showPrescription(
      rxFull({ id: 'p1', source: 'external', examiner: null, doctor_name: 'د. هالة', clinic_name: 'عيادة النور' }),
    )
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })
    const card = within(await screen.findByRole('article', { name: p.title }))
    expect(card.getByText('د. هالة')).toBeTruthy()
    expect(card.getByText('عيادة النور')).toBeTruthy()
    expect(card.queryByText(p.examiner)).toBeNull()
  })

  it('opens the print dialog by itself with ?print=1', async () => {
    const print = vi.fn()
    window.print = print
    showPrescription(rxFull({ id: 'p1' }))
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/print?print=1' })
    await screen.findByRole('article', { name: p.title })
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
  })

  it('prints only when asked', async () => {
    const print = vi.fn()
    window.print = print
    showPrescription(rxFull({ id: 'p1' }))
    const { user } = renderApp(<AppRoutes />, { route: '/prescriptions/p1/print' })
    await screen.findByRole('article', { name: p.title })
    expect(print).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: p.print }))
    expect(print).toHaveBeenCalledTimes(1)
  })
})
