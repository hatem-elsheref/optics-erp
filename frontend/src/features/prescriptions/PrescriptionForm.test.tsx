import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { branchStore } from '@/lib/branchStore'
import { cairoToday } from '@/lib/time'
import { customerOf, showCustomer } from '@/test/customers'
import { csrf, maadi, nasrCity, signedIn } from '@/test/me'
import { option, picker } from '@/test/pick'
import {
  examinersAre,
  historyIs,
  recorderMe,
  rxCell,
  rxFull,
  rxLine,
  rxSaves,
  showPrescription,
} from '@/test/prescriptions'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const f = ar.prescriptions.form
const customer = customerOf({ id: 'c1', name: 'أحمد محمود' })

const cell = rxCell

const open = async (route = '/customers/c1/prescriptions/new') => {
  const view = renderApp(<AppRoutes />, { route })
  await screen.findByRole('heading', { level: 1 })
  return view
}

const saves = rxSaves

beforeEach(() => {
  server.use(csrf())
  showCustomer(customer)
  historyIs()
  examinersAre({ id: 'u1', name: 'منى' }, { id: 'u2', name: 'د. سامي' })
})

describe('recording a prescription', () => {
  it('sends the values exactly as typed and stepped, as text', async () => {
    signedIn(recorderMe(true))
    const sent = saves()
    const { user, router } = await open()

    await user.type(cell('sph', 'od'), '-2.5')
    await user.tab()
    expect(cell('sph', 'od').value).toBe('-2.50')
    await user.type(cell('cyl', 'od'), '-0.5')
    await user.type(cell('axis', 'od'), '90')
    await user.type(cell('sph', 'os'), '1.5')
    await user.keyboard('{ArrowUp}')
    expect(cell('sph', 'os').value).toBe('+1.75')
    await user.type(screen.getByRole('textbox', { name: f.pdBinocular }), '63')
    await user.click(screen.getByRole('button', { name: f.save }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.branch).toBe('b1')
    expect(sent[0]!.body).toEqual({
      source: 'in_shop',
      examiner_id: 'u1',
      examined_on: cairoToday(),
      purpose: ['distance'],
      recall_months: 12,
      pd_binocular: '63.0',
      notes: null,
      lines: [
        { eye: 'od', kind: 'spectacle', sph: '-2.50', cyl: '-0.50', axis: 90 },
        { eye: 'os', kind: 'spectacle', sph: '1.75' },
      ],
      attachment_ids: [],
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/customers/c1'))
    expect(router.state.location.search).toBe('?tab=prescriptions')
  })

  it('steps with + and − once a value is there, and crosses zero exactly', async () => {
    signedIn(recorderMe(true))
    const { user } = await open()
    await user.type(cell('sph', 'od'), '-0.25')
    await user.keyboard('+')
    expect(cell('sph', 'od').value).toBe('0.00')
    await user.keyboard('+')
    expect(cell('sph', 'od').value).toBe('+0.25')
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(cell('sph', 'od').value).toBe('-0.50')
    await user.type(cell('axis', 'od'), '179')
    await user.keyboard('{ArrowUp}')
    expect(cell('axis', 'od').value).toBe('180')
    await user.click(
      screen.getByRole('button', {
        name: f.stepUp.replace('{{label}}', ar.prescriptions.values.axis) + ' — ' + ar.prescriptions.eyes.od,
      }),
    )
    expect(cell('axis', 'od').value).toBe('180')
  })

  it('lists the examiners of the active branch and names the person themselves first', async () => {
    signedIn(recorderMe(true))
    let branch: string | null = null
    server.use(
      http.get(url('/api/examiners'), ({ request }) => {
        branch = request.headers.get('X-Branch-Id')
        return HttpResponse.json({
          data: [
            { id: 'u1', name: 'منى' },
            { id: 'u2', name: 'د. سامي' },
          ],
        })
      }),
    )
    const { user } = await open()
    await waitFor(() => expect(picker(f.examiner).textContent).toContain('منى'))
    expect(branch).toBe('b1')
    await user.click(picker(f.examiner))
    expect(await option('د. سامي')).toBeTruthy()
  })

  it('starts outside for someone who does not examine, and swaps the fields with the source', async () => {
    signedIn(recorderMe(false))
    const sent = saves()
    const { user } = await open()

    expect(screen.getByRole('radio', { name: f.external }).getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByRole('button', { name: f.examiner })).toBeNull()
    await user.click(screen.getByRole('radio', { name: f.inShop }))
    expect(picker(f.examiner)).toBeTruthy()
    expect(screen.queryByRole('textbox', { name: f.doctor })).toBeNull()
    await user.click(screen.getByRole('radio', { name: f.external }))

    await user.type(screen.getByRole('textbox', { name: f.doctor }), 'د. هالة')
    await user.type(cell('sph', 'od'), '-1')
    await user.click(screen.getByRole('button', { name: f.save }))

    await waitFor(() => expect(sent).toHaveLength(1))
    const body = sent[0]!.body
    expect(body).toMatchObject({ source: 'external', doctor_name: 'د. هالة', clinic_name: null, issued_on: null })
    expect(body).not.toHaveProperty('examiner_id')
    expect(body.lines).toEqual([{ eye: 'od', kind: 'spectacle', sph: '-1.00' }])
  })

  it('puts the server refusals on their fields', async () => {
    signedIn(recorderMe(true))
    const sent = saves(() =>
      HttpResponse.json(
        {
          message: 'no',
          errors: {
            examiner_id: [{ code: 'examiner_not_eligible', params: {} }],
            'lines.1.add': [{ code: 'add_not_allowed', params: {} }],
            pd_binocular: [{ code: 'pd_conflict', params: {} }],
          },
        },
        { status: 422 },
      ),
    )
    const { user } = await open()
    await user.type(cell('sph', 'od'), '-1')
    await user.type(cell('sph', 'os'), '-1')
    await user.click(screen.getByRole('button', { name: f.save }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(await screen.findByText(ar.errors.examiner_not_eligible)).toBeTruthy()
    expect(screen.getByText(ar.errors.pd_conflict)).toBeTruthy()
    expect(screen.getByText(ar.errors.add_not_allowed)).toBeTruthy()
    expect(cell('add', 'os').getAttribute('aria-invalid')).toBe('true')
    expect(cell('add', 'od').getAttribute('aria-invalid')).toBe('false')
  })

  it('checks the values before sending', async () => {
    signedIn(recorderMe(true))
    const sent = saves()
    const { user } = await open()
    await user.type(cell('sph', 'od'), '-2.30')
    await user.type(cell('axis', 'od'), '90')
    await user.click(screen.getByRole('button', { name: f.save }))
    expect(await screen.findByText(ar.errors.multiple_of.replace('{{value}}', '0.25'))).toBeTruthy()
    expect(screen.getByText(ar.errors.prohibited)).toBeTruthy()
    expect(sent).toHaveLength(0)
  })

  it('shows the latest prescription beside each value, in warning for a big sphere change', async () => {
    signedIn(recorderMe(true))
    showCustomer(
      customerOf({
        id: 'c1',
        latest_prescription: {
          id: 'p1',
          number: 'RX-MAA-2026-000004',
          examined_on: '2026-11-02',
          source: 'in_shop',
          purpose: ['distance'],
          pd_binocular: null,
          lines: [rxLine({ eye: 'od', sph: '-2.00' }), rxLine({ eye: 'os', sph: '-1.75' })],
        },
      }),
    )
    const { user } = await open()
    expect(await screen.findByText(/RX-MAA-2026-000004/)).toBeTruthy()

    await user.type(cell('sph', 'od'), '-2.25')
    const od = within(document.getElementById(cell('sph', 'od').getAttribute('aria-describedby')!.split(' ')[0]!)!)
    expect(od.getByText('\u22122.00')).toBeTruthy()
    expect(od.getByText('\u22120.25')).toBeTruthy()
    expect(od.queryByText(f.bigChange)).toBeNull()

    await user.clear(cell('sph', 'od'))
    await user.type(cell('sph', 'od'), '-3.25')
    const hint = document.getElementById(cell('sph', 'od').getAttribute('aria-describedby')!.split(' ')[0]!)!
    expect(within(hint).getByText('\u22121.25')).toBeTruthy()
    expect(within(hint).getByText(f.bigChange)).toBeTruthy()
  })

  it('shows the latest binocular PD beside the PD', async () => {
    signedIn(recorderMe(true))
    showCustomer(
      customerOf({
        id: 'c1',
        latest_prescription: {
          id: 'p1',
          number: 'RX-MAA-2026-000004',
          examined_on: '2026-11-02',
          source: 'in_shop',
          purpose: ['distance'],
          pd_binocular: '63.0',
          lines: [rxLine({ eye: 'od', sph: '-2.00' }), rxLine({ eye: 'os', sph: '-1.75' })],
        },
      }),
    )
    const { user } = await open()
    expect(await screen.findByText(/RX-MAA-2026-000004/)).toBeTruthy()
    const pd = screen.getByRole('textbox', { name: f.pdBinocular })
    await user.type(pd, '64')
    const hint = within(document.getElementById(pd.getAttribute('aria-describedby')!.split(' ')[0]!)!)
    expect(hint.getByText('63.0')).toBeTruthy()
    expect(hint.getByText('+1.0')).toBeTruthy()
  })

  it('asks before leaving with unsaved values', async () => {
    signedIn(recorderMe(true))
    const { user, router } = await open()
    await user.type(cell('sph', 'od'), '-1')
    await user.click(screen.getByRole('link', { name: f.cancel }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: ar.unsaved.keep }))
    expect(router.state.location.pathname).toBe('/customers/c1/prescriptions/new')

    await user.click(screen.getByRole('link', { name: f.cancel }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: ar.unsaved.discard }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/customers/c1'))
  })

  it('attaches photos uploaded before saving', async () => {
    signedIn(recorderMe(true))
    const sent = saves()
    let pending: string | null = null
    server.use(
      http.post(url('/api/customers/c1/attachments'), async ({ request }) => {
        pending = String((await request.formData()).get('pending'))
        return HttpResponse.json(
          { data: { id: 'a7', original_name: 'rx.jpg', mime: 'image/jpeg', size: 2048 } },
          { status: 201 },
        )
      }),
    )
    const { user } = await open()
    const input = screen.getByLabelText(f.choosePhotos) as HTMLInputElement
    await user.upload(input, new File(['x'], 'rx.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByText('rx.jpg')).toBeTruthy()
    expect(pending).toBe('1')
    await user.type(cell('sph', 'od'), '-1')
    await user.click(screen.getByRole('button', { name: f.save }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body.attachment_ids).toEqual(['a7'])
  })
})

describe('correcting a prescription', () => {
  it('starts from the original and sends the correction', async () => {
    signedIn(recorderMe(true))
    showPrescription(
      rxFull({
        id: 'p1',
        examiner: { id: 'u2', name: 'د. سامي' },
        purpose: ['distance', 'near'],
        pd_binocular: null,
        notes: 'قديمة',
        lines: [
          rxLine({ eye: 'od', sph: '-2.00', cyl: '-0.50', axis: 90, add: '1.50', pd: '31.5' }),
          rxLine({ eye: 'os', sph: '1.25', pd: '32.0' }),
        ],
      }),
    )
    const sent = saves()
    const { user } = await open('/prescriptions/p1/correct')

    expect(await screen.findByText(f.titleCorrect.replace('{{number}}', 'RX-MAA-2026-000004'))).toBeTruthy()
    await waitFor(() => expect(cell('sph', 'od').value).toBe('-2.00'))
    expect(cell('sph', 'os').value).toBe('+1.25')
    expect(cell('add', 'od').value).toBe('+1.50')
    expect(cell('pd', 'od').value).toBe('31.5')
    expect(picker(f.examiner).textContent).toContain('د. سامي')

    await user.clear(cell('sph', 'od'))
    await user.type(cell('sph', 'od'), '-2.25')
    fireEvent.blur(cell('sph', 'od'))
    await user.click(screen.getByRole('button', { name: f.save }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.path).toBe('/api/prescriptions/p1/correct')
    expect(sent[0]!.body).toMatchObject({
      source: 'in_shop',
      examiner_id: 'u2',
      examined_on: '2026-11-02',
      purpose: ['distance', 'near'],
      pd_binocular: null,
      notes: 'قديمة',
      lines: [
        { eye: 'od', kind: 'spectacle', sph: '-2.25', cyl: '-0.50', axis: 90, add: '1.50', pd: '31.5' },
        { eye: 'os', kind: 'spectacle', sph: '1.25', pd: '32.0' },
      ],
    })
  })

  it('opens on the contact lenses tab when the original has only contact lenses', async () => {
    signedIn(recorderMe(true))
    showPrescription(
      rxFull({
        id: 'p1',
        purpose: ['contact'],
        lines: [
          rxLine({ eye: 'od', kind: 'contact', sph: '-2.00' }),
          rxLine({ eye: 'os', kind: 'contact', sph: '-1.75' }),
        ],
      }),
    )
    await open('/prescriptions/p1/correct')
    await waitFor(() =>
      expect(screen.getByRole('tab', { selected: true }).textContent).toContain(ar.prescriptions.kinds.contact),
    )
  })

  it('says when the prescription was already corrected', async () => {
    signedIn(recorderMe(true))
    showPrescription(rxFull({ id: 'p1', corrected_by: { id: 'p2', number: 'RX-MAA-2026-000005' } }))
    renderApp(<AppRoutes />, { route: '/prescriptions/p1/correct' })
    expect(await screen.findByText(ar.errors.already_corrected)).toBeTruthy()
    expect(screen.queryByRole('button', { name: f.save })).toBeNull()
  })
})

describe('with a warehouse as the active branch', () => {
  const me = () => ({
    ...recorderMe(true),
    branches: [{ ...maadi, kind: 'warehouse' as const }, nasrCity],
  })
  const switchTo = (id: string) => act(() => branchStore.set(id))

  it.each(['/customers/c1/prescriptions/new', '/prescriptions/p1/correct'])(
    'says why at %s, and opens the form on switching to a shop',
    async (route) => {
      signedIn(me())
      showPrescription(rxFull({ id: 'p1' }))
      renderApp(<AppRoutes />, { route })
      expect(await screen.findByText(ar.errors.branch_not_shop)).toBeTruthy()
      expect(screen.queryByRole('button', { name: f.save })).toBeNull()

      switchTo(nasrCity.id)

      expect(await screen.findByRole('button', { name: f.save })).toBeTruthy()
      expect(screen.queryByText(ar.errors.branch_not_shop)).toBeNull()
    },
  )

  it('keeps an open form in its shop: what was typed, the save and the photo', async () => {
    signedIn({ ...recorderMe(true), branches: [maadi, { ...nasrCity, kind: 'warehouse' }] })
    const sent = saves()
    const uploads: (string | null)[] = []
    server.use(
      http.post(url('/api/customers/c1/attachments'), ({ request }) => {
        uploads.push(request.headers.get('X-Branch-Id'))
        return HttpResponse.json({ data: { id: 'a1', original_name: 'rx.jpg' } }, { status: 201 })
      }),
    )
    const { user } = await open()
    await user.type(cell('sph', 'od'), '-2.50')
    const note = f.openedIn.replace('{{branch}}', maadi.name)
    expect(screen.queryByText(note)).toBeNull()

    switchTo(nasrCity.id)

    expect(await screen.findByText(note)).toBeTruthy()
    expect(cell('sph', 'od').value).toBe('-2.50')
    await user.upload(screen.getByLabelText(f.choosePhotos, { selector: 'input' }), [
      new File(['x'], 'rx.jpg', { type: 'image/jpeg' }),
    ])
    expect(await screen.findByText('rx.jpg')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: f.save }))

    await waitFor(() => expect(sent).toHaveLength(1))
    expect([sent[0]!.branch, uploads]).toEqual([maadi.id, [maadi.id]])
  })
})
