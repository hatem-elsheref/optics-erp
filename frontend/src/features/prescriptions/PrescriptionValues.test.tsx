import { screen, waitFor } from '@testing-library/react'
import { HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { customerOf, showCustomer } from '@/test/customers'
import { csrf, signedIn } from '@/test/me'
import { picker } from '@/test/pick'
import {
  examinersAre,
  historyIs,
  recorderMe,
  rxCell as cell,
  rxFull,
  rxLine,
  rxSaves,
  showPrescription,
} from '@/test/prescriptions'
import { renderApp } from '@/test/render'
import { server } from '@/test/server'

const f = ar.prescriptions.form
const k = ar.prescriptions.kinds

const open = async (route = '/customers/c1/prescriptions/new') => {
  const view = renderApp(<AppRoutes />, { route })
  await screen.findByRole('heading', { level: 1 })
  return view
}
const tab = (kind: keyof typeof k) => screen.getByRole('tab', { name: new RegExp(k[kind]) })

beforeEach(() => {
  server.use(csrf())
  showCustomer(customerOf({ id: 'c1', name: 'أحمد محمود' }))
  historyIs()
  examinersAre({ id: 'u1', name: 'منى' }, { id: 'u2', name: 'د. سامي' })
  signedIn(recorderMe(true))
})

describe('the values as typed', () => {
  it('writes each value to its places without leaving the field, Arabic digits and the real minus too', async () => {
    const sent = rxSaves()
    const { user } = await open()
    await user.type(cell('sph', 'od'), '-2.5')
    await user.type(cell('cyl', 'od'), '\u22120.5')
    await user.type(cell('axis', 'od'), '٩٠')
    await user.type(cell('sph', 'os'), '٢٫٢٥')
    await user.keyboard('{Enter}')

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body.lines).toEqual([
      { eye: 'od', kind: 'spectacle', sph: '-2.50', cyl: '-0.50', axis: 90 },
      { eye: 'os', kind: 'spectacle', sph: '2.25' },
    ])
  })

  it('takes "pl" for plano', async () => {
    const sent = rxSaves()
    const { user } = await open()
    await user.type(cell('sph', 'od'), 'pl')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body.lines).toEqual([{ eye: 'od', kind: 'spectacle', sph: '0.00' }])
  })

  it('leaves a value off the step as it is on ↑/↓', async () => {
    const { user } = await open()
    await user.type(cell('sph', 'od'), '-2.3')
    await user.keyboard('{ArrowUp}')
    expect(cell('sph', 'od').value).toBe('-2.3')
    await user.keyboard('{ArrowDown}')
    expect(cell('sph', 'od').value).toBe('-2.3')
  })

  it('lays the grid out left to right, as on paper, in Arabic too', async () => {
    await open()
    expect(cell('sph', 'od').closest('[dir]')!.getAttribute('dir')).toBe('ltr')
    expect(cell('sph', 'od').closest('.\\@container')!.getAttribute('dir')).toBe('ltr')
  })

  it('copies the right eye to the left in one press, per group', async () => {
    const { user } = await open()
    await user.type(cell('sph', 'od'), '-1.5')
    await user.type(cell('add', 'od'), '2')
    await user.click(screen.getAllByRole('button', { name: /اليمنى إلى اليسرى/ })[0]!)
    expect(cell('sph', 'os').value).toBe('-1.50')
    expect(cell('add', 'os').value).toBe('+2.00')
    expect(cell('prism', 'os').value).toBe('')
  })
})

describe('a refused save', () => {
  it('opens the tab holding the first error and marks it', async () => {
    const sent = rxSaves()
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: ar.prescriptions.purposes.contact }))
    await user.type(cell('sph', 'od'), '-1')
    await user.click(tab('contact'))
    await user.type(cell('sph', 'od'), '-1')
    await user.type(cell('bc', 'od'), '7.03')
    await user.click(tab('spectacle'))

    await user.click(screen.getByRole('button', { name: f.save }))
    await waitFor(() => expect(tab('contact').getAttribute('aria-selected')).toBe('true'))
    expect(tab('contact').textContent).toContain(f.tabHasErrors)
    expect(tab('spectacle').textContent).not.toContain(f.tabHasErrors)
    expect(screen.getByText(ar.errors.multiple_of.replace('{{value}}', '0.05'))).toBeTruthy()
    expect(sent).toHaveLength(0)
  })

  it('opens the tab of a field the server refused', async () => {
    const sent = rxSaves(() =>
      HttpResponse.json(
        { message: 'no', errors: { 'lines.1.bc': [{ code: 'between', params: { min: '7.00', max: '10.00' } }] } },
        { status: 422 },
      ),
    )
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: ar.prescriptions.purposes.contact }))
    await user.type(cell('sph', 'od'), '-1')
    await user.click(tab('contact'))
    await user.type(cell('sph', 'od'), '-1')
    await user.click(tab('spectacle'))

    await user.click(screen.getByRole('button', { name: f.save }))
    await waitFor(() => expect(sent).toHaveLength(1))
    await waitFor(() => expect(tab('contact').getAttribute('aria-selected')).toBe('true'))
    expect(tab('contact').textContent).toContain(f.tabHasErrors)
    expect(cell('bc', 'od').getAttribute('aria-invalid')).toBe('true')
  })
})

describe('a correction', () => {
  it('keeps the original examiner even when they are not in this branch', async () => {
    examinersAre({ id: 'u1', name: 'منى' })
    showPrescription(
      rxFull({ id: 'p1', examiner: { id: 'u7', name: 'د. كريم' }, lines: [rxLine({ eye: 'od', sph: '-2.00' })] }),
    )
    const sent = rxSaves()
    const { user } = await open('/prescriptions/p1/correct')
    await waitFor(() => expect(picker(f.examiner).textContent).toContain('د. كريم'))
    await user.click(screen.getByRole('button', { name: f.save }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body.examiner_id).toBe('u7')
  })
})

describe('multifocal contact lenses', () => {
  it('sends an ADD typed on a contact line when only contact lenses are asked for', async () => {
    const sent = rxSaves()
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: ar.prescriptions.purposes.distance }))
    await user.click(screen.getByRole('button', { name: ar.prescriptions.purposes.contact }))
    await user.click(tab('contact'))
    await user.type(cell('sph', 'od'), '-1')
    await user.type(cell('add', 'od'), '2')
    await user.click(screen.getByRole('button', { name: f.save }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body.purpose).toEqual(['contact'])
    expect(sent[0]!.body.lines).toEqual([{ eye: 'od', kind: 'contact', sph: '-1.00', add: '2.00' }])
  })

  it('refuses an ADD on glasses for distance alone, but not on the contact line beside it', async () => {
    const sent = rxSaves()
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: ar.prescriptions.purposes.contact }))
    await user.type(cell('sph', 'od'), '-1')
    await user.type(cell('add', 'od'), '2')
    await user.click(tab('contact'))
    await user.type(cell('sph', 'od'), '-1')
    await user.type(cell('add', 'od'), '2')
    await user.click(screen.getByRole('button', { name: f.save }))

    await waitFor(() => expect(tab('spectacle').getAttribute('aria-selected')).toBe('true'))
    expect(tab('spectacle').textContent).toContain(f.tabHasErrors)
    expect(tab('contact').textContent).not.toContain(f.tabHasErrors)
    expect(sent).toHaveLength(0)
  })

  it('keeps a contact line ADD through a correction', async () => {
    showPrescription(
      rxFull({
        id: 'p1',
        purpose: ['contact'],
        pd_binocular: null,
        lines: [
          rxLine({ eye: 'od', kind: 'contact', sph: '-1.00', add: '2.00', bc: '8.60' }),
          rxLine({ eye: 'os', kind: 'contact', sph: '-1.25', add: '2.00', bc: '8.60' }),
        ],
      }),
    )
    const sent = rxSaves()
    const { user } = await open('/prescriptions/p1/correct')
    await waitFor(() => expect(picker(f.examiner).textContent).toContain('د. سامي'))
    await user.click(tab('contact'))
    await waitFor(() => expect(cell('add', 'od').value).toBe('+2.00'))
    await user.click(screen.getByRole('button', { name: f.save }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body.lines).toEqual([
      { eye: 'od', kind: 'contact', sph: '-1.00', add: '2.00', bc: '8.60' },
      { eye: 'os', kind: 'contact', sph: '-1.25', add: '2.00', bc: '8.60' },
    ])
  })
})
