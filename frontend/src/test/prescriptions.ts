import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'

import type { Line, Prescription, PrescriptionItem } from '@/features/prescriptions/api'
import ar from '@/i18n/ar.json'

import { makeMe, maadi } from './me'
import { paged } from './paged'
import { server, url } from './server'

/** Someone at the counter who records prescriptions; `examine` also lets them be named examiner. */
export const recorderMe = (examine = false) =>
  makeMe({
    id: 'u1',
    permissions: [
      'customers.view',
      'customers.manage',
      'prescriptions.create',
      ...(examine ? ['prescriptions.examine'] : []),
    ],
  })

/** A line with nothing but what is given (backend `LineResource`). */
export const rxLine = (over: Partial<Line> & Pick<Line, 'eye'>): Line => ({
  id: `l-${over.eye}-${over.kind ?? 'spectacle'}`,
  kind: 'spectacle',
  sph: '0.00',
  cyl: null,
  axis: null,
  add: null,
  prism: null,
  prism_base: null,
  va: null,
  pd: null,
  height: null,
  bc: null,
  dia: null,
  brand: null,
  ...over,
})

/** A history entry (backend `PrescriptionListResource`). */
export const rxItem = (over: Partial<PrescriptionItem> = {}): PrescriptionItem => ({
  id: 'p1',
  number: 'RX-MAA-2026-000004',
  customer_id: 'c1',
  branch: maadi,
  source: 'in_shop',
  examiner: { id: 'u2', name: 'د. سامي' },
  doctor_name: null,
  clinic_name: null,
  issued_on: null,
  examined_on: '2026-11-02',
  purpose: ['distance'],
  recall_months: 12,
  pd_binocular: '63.0',
  notes: null,
  corrects_id: null,
  corrected_by: null,
  lines: [rxLine({ eye: 'od', sph: '-2.00', cyl: '-0.50', axis: 90 }), rxLine({ eye: 'os', sph: '-1.75' })],
  attachments_count: 0,
  created_at: '2026-11-02T10:00:00+02:00',
  ...over,
})

/** A whole record (backend `PrescriptionResource`). */
export const rxFull = (over: Partial<Prescription> = {}): Prescription => ({
  ...rxItem(),
  customer: { id: 'c1', code: 'C-2026-000001', name: 'أحمد محمود' },
  recorded_by: { id: 'u1', name: 'منى' },
  corrected_by: null,
  corrects: null,
  attachments: [],
  ...over,
})

export const examinersAre = (...people: { id: string; name: string }[]) =>
  server.use(http.get(url('/api/examiners'), () => HttpResponse.json({ data: people })))

export const historyIs = (...items: PrescriptionItem[]) =>
  server.use(http.get(url('/api/customers/:id/prescriptions'), () => paged(items, { perPage: 10 })))

export const showPrescription = (prescription: Prescription) =>
  server.use(http.get(url(`/api/prescriptions/${prescription.id}`), () => HttpResponse.json({ data: prescription })))

/** A value's input on the prescription form, by its accessible name ("SPH — العين اليمنى (OD)"). */
export const rxCell = (value: keyof typeof ar.prescriptions.values, eye: 'od' | 'os') =>
  screen.getByRole('textbox', {
    name: ar.prescriptions.form.cell
      .replace('{{value}}', ar.prescriptions.values[value])
      .replace('{{eye}}', ar.prescriptions.eyes[eye]),
  }) as HTMLInputElement

type Sent = { body: Record<string, unknown>; branch: string | null; path: string }

/** Answers prescription saves (record and correct) with `answer` and keeps what was sent. */
export function rxSaves(
  answer: () => Response = () => HttpResponse.json({ data: rxFull({ id: 'p9' }) }, { status: 201 }),
): Sent[] {
  const sent: Sent[] = []
  const take = async ({ request }: { request: Request }) => {
    sent.push({
      body: (await request.json()) as Record<string, unknown>,
      branch: request.headers.get('X-Branch-Id'),
      path: new URL(request.url).pathname,
    })
    return answer()
  }
  server.use(
    http.post(url('/api/customers/:id/prescriptions'), take),
    http.post(url('/api/prescriptions/:id/correct'), take),
  )
  return sent
}
