import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { counterMe, customerOf, refuse, showCustomer } from '@/test/customers'
import { csrf, inWarehouse, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

import type { Attachment, LatestPrescription } from './api'

const customer = customerOf({ id: 'c1', name: 'أحمد محمود', age: 41 })

const open = (tab = '') => renderApp(<AppRoutes />, { route: `/customers/c1${tab}` })

const header = async () => {
  await screen.findByRole('heading', { level: 1, name: customer.name })
  return screen
}

const latest: LatestPrescription = {
  id: 'p1',
  number: 'RX-MAA-2026-000004',
  examined_on: '2026-11-02',
  source: 'in_shop',
  purpose: ['distance'],
  pd_binocular: '63.0',
  lines: [
    { ...line(), id: 'l1', eye: 'od', sph: '-2.25', cyl: '-0.50', axis: 90 },
    { ...line(), id: 'l2', eye: 'os', sph: '-1.75' },
  ],
}

function line() {
  return {
    kind: 'spectacle' as const,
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
  }
}

const file = (over: Partial<Attachment> = {}): Attachment => ({
  id: 'a1',
  customer_id: 'c1',
  prescription_id: null,
  pending: false,
  original_name: 'card.pdf',
  mime: 'application/pdf',
  size: 120_000,
  uploaded_by: { id: 'u1', name: 'منى' },
  created_at: '2026-12-28T09:00:00+02:00',
  ...over,
})

beforeEach(() => {
  server.use(csrf())
  showCustomer(customer)
})

describe('the header', () => {
  it('offers edit, archive and a new prescription only with their permissions', async () => {
    signedIn(counterMe(['customers.view']))
    open()
    await header()

    expect(screen.getByText('41 سنة')).toBeTruthy()
    expect(screen.queryByRole('button', { name: ar.common.edit })).toBeNull()
    expect(screen.queryByRole('button', { name: ar.customers.archive })).toBeNull()
    expect(screen.queryByRole('link', { name: ar.customers.page.newPrescription })).toBeNull()
  })

  it('shows every action to someone who may do them, the new prescription leading to its form', async () => {
    signedIn(counterMe(['customers.view', 'customers.manage', 'prescriptions.create']))
    open()
    await header()

    expect(screen.getByRole('button', { name: ar.common.edit })).toBeTruthy()
    expect(screen.getByRole('button', { name: ar.customers.archive })).toBeTruthy()
    expect(screen.getByRole('link', { name: ar.customers.page.newPrescription }).getAttribute('href')).toBe(
      '/customers/c1/prescriptions/new',
    )
  })

  it('offers restore and no new prescription for an archived customer', async () => {
    signedIn(counterMe(['customers.view', 'customers.manage', 'prescriptions.create']))
    showCustomer({ ...customer, archived_at: '2026-12-01T10:00:00+02:00' })
    open()
    await header()

    expect(screen.getByRole('button', { name: ar.customers.restore })).toBeTruthy()
    expect(screen.queryByRole('link', { name: ar.customers.page.newPrescription })).toBeNull()
    expect(screen.getByText(ar.customers.page.archivedNote)).toBeTruthy()
  })

  it('links WhatsApp only for a checked mobile that agreed to it', async () => {
    signedIn(counterMe(['customers.view']))
    showCustomer({ ...customer, whatsapp_opt_in: true })
    const view = open()
    const name = `مراسلة ${customer.name} على واتساب`
    expect((await screen.findByRole('link', { name })).getAttribute('href')).toBe('https://wa.me/201012345678')
    view.unmount()

    showCustomer({ ...customer, whatsapp_opt_in: true, mobile: '+442079460958', mobile_verified: false })
    open()
    await header()
    expect(screen.queryByRole('link', { name })).toBeNull()
  })

  it('archives after a confirmation that names them, in the active branch, with an Undo that restores', async () => {
    signedIn(counterMe())
    const calls: { path: string; branch: string | null }[] = []
    server.use(
      http.post(url('/api/customers/c1/:action'), ({ request, params }) => {
        calls.push({ path: String(params.action), branch: request.headers.get('X-Branch-Id') })
        return HttpResponse.json({ data: customer })
      }),
    )
    const { user } = open()
    await header()

    await user.click(screen.getByRole('button', { name: ar.customers.archive }))
    const dialog = await screen.findByRole('dialog', { name: `أرشفة ${customer.name}؟` })
    await user.click(within(dialog).getByRole('button', { name: ar.customers.archive }))
    await user.click(await screen.findByRole('button', { name: ar.common.undo }))

    await waitFor(() => expect(calls).toHaveLength(2))
    expect(calls).toEqual([
      { path: 'archive', branch: 'b1' },
      { path: 'restore', branch: 'b1' },
    ])
  })
})

describe('the overview', () => {
  it('shows the latest prescription eye by eye, and the next exam', async () => {
    signedIn(counterMe(['customers.view']))
    showCustomer({ ...customer, latest_prescription: latest, next_exam_due_on: '2027-11-02' })
    open()

    const card = await screen.findByRole('region', { name: ar.customers.overview.latest })
    const od = within(card).getByRole('row', { name: /OD/ })
    expect(
      within(od)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['-2.25', '-0.50', '90', ar.common.empty])
    // Not given: nothing to see (a dash reads as a minus on paper), only a word for screen readers.
    expect(within(od).getAllByRole('cell')[3]!.firstElementChild!.className).toContain('sr-only')
    expect(within(card).getByRole('table').getAttribute('dir')).toBe('ltr')
    expect(within(card).getByText('RX-MAA-2026-000004')).toBeTruthy()
    expect(screen.getByText(ar.customers.overview.nextExam)).toBeTruthy()
  })

  it('says when there is no prescription yet', async () => {
    signedIn(counterMe(['customers.view']))
    open()
    expect(await screen.findByText(ar.customers.overview.noPrescription)).toBeTruthy()
  })
})

describe('the activity tab', () => {
  it('is not there without audit.view', async () => {
    signedIn(counterMe(['customers.view']))
    open('?tab=activity')
    await header()

    expect(screen.queryByRole('tab', { name: ar.customers.page.tabs.activity })).toBeNull()
    expect(screen.getByRole('tab', { name: ar.customers.page.tabs.overview }).getAttribute('aria-selected')).toBe(
      'true',
    )
  })

  it('reads the trail filtered to this customer', async () => {
    signedIn(counterMe(['customers.view', 'audit.view']))
    let asked: Record<string, string> = {}
    server.use(
      http.get(url('/api/audit-events'), ({ request }) => {
        asked = Object.fromEntries(new URL(request.url).searchParams)
        return paged([
          {
            id: 'e1',
            occurred_at: '2026-12-28T09:00:00+02:00',
            actor_name: 'منى',
            branch_id: 'b1',
            event: 'prescription.created',
            subject_type: 'prescription',
            subject_label: 'RX-MAA-2026-000004',
            data: {},
            reason: null,
          },
        ])
      }),
    )
    open('?tab=activity')

    expect(await screen.findByText('RX-MAA-2026-000004')).toBeTruthy()
    expect(screen.getByText(ar.audit.events.prescription.created)).toBeTruthy()
    expect(asked).toMatchObject({ subject_type: 'customer', subject_id: 'c1' })
  })
})

describe('attachments', () => {
  const list = (...rows: Attachment[]) =>
    server.use(http.get(url('/api/customers/c1/attachments'), () => paged(rows, { perPage: 25 })))

  it('uploads a document in the active branch, and names a file that is too big without sending it', async () => {
    signedIn(counterMe(['customers.view', 'prescriptions.create']))
    list()
    const sent: { name: string; branch: string | null }[] = []
    server.use(
      http.post(url('/api/customers/c1/attachments'), async ({ request }) => {
        const form = await request.formData()
        sent.push({ name: (form.get('file') as File).name, branch: request.headers.get('X-Branch-Id') })
        return HttpResponse.json({ data: file() }, { status: 201 })
      }),
    )
    const { user } = open('?tab=attachments')
    await screen.findByText(ar.customers.attachments.empty)

    const input = screen.getByLabelText<HTMLInputElement>(ar.customers.attachments.upload, { selector: 'input' })
    const big = new File(['x'], 'scan.pdf', { type: 'application/pdf' })
    Object.defineProperty(big, 'size', { value: 9 * 1024 * 1024 })
    await user.upload(input, [new File(['%PDF'], 'card.pdf', { type: 'application/pdf' }), big])

    expect(await screen.findByText('scan.pdf أكبر من 8 ميجابايت.')).toBeTruthy()
    await waitFor(() => expect(sent).toEqual([{ name: 'card.pdf', branch: 'b1' }]))
  })

  it('says why the server refused a file', async () => {
    signedIn(counterMe(['customers.view', 'prescriptions.create']))
    list()
    server.use(http.post(url('/api/customers/c1/attachments'), () => refuse('file', 'heic_unsupported')))
    const { user } = open('?tab=attachments')
    await screen.findByText(ar.customers.attachments.empty)

    const input = screen.getByLabelText<HTMLInputElement>(ar.customers.attachments.upload, { selector: 'input' })
    await user.upload(input, new File(['x'], 'eye.heic', { type: 'image/heic' }))

    expect(await screen.findByText(`تعذّر رفع eye.heic: ${ar.errors.heic_unsupported}`)).toBeTruthy()
  })

  it('opens a file with a link asked for on each open', async () => {
    signedIn(counterMe(['customers.view']))
    list(file())
    let asked = 0
    server.use(
      http.get(url('/api/attachments/a1/url'), () => {
        asked += 1
        return HttpResponse.json({ data: { url: `https://shop.test/files/a1?n=${asked}`, expires_at: 'x' } })
      }),
    )
    const tab = { opener: {}, location: { href: '' }, close: vi.fn() }
    const openWindow = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    const { user } = open('?tab=attachments')

    const button = await screen.findByRole('button', { name: 'فتح card.pdf' })
    expect(screen.queryByRole('button', { name: 'حذف card.pdf' })).toBeNull()
    await user.click(button)
    await waitFor(() => expect(tab.location.href).toBe('https://shop.test/files/a1?n=1'))
    await user.click(button)
    await waitFor(() => expect(tab.location.href).toBe('https://shop.test/files/a1?n=2'))
    expect(tab.opener).toBeNull()
    openWindow.mockRestore()
  })

  it('removes at once after a confirmation naming the file', async () => {
    signedIn(counterMe(['customers.view', 'prescriptions.create']))
    let rows = [file(), file({ id: 'a2', original_name: 'old.pdf' })]
    server.use(
      http.get(url('/api/customers/c1/attachments'), () => paged(rows, { perPage: 25 })),
      http.delete(url('/api/attachments/:id'), ({ params, request }) => {
        expect(request.headers.get('X-Branch-Id')).toBe('b1')
        rows = rows.filter((row) => row.id !== params.id)
        return HttpResponse.json({ data: null })
      }),
    )
    const { user } = open('?tab=attachments')

    await user.click(await screen.findByRole('button', { name: 'حذف old.pdf' }))
    const dialog = await screen.findByRole('dialog', { name: 'حذف old.pdf؟' })
    await user.click(within(dialog).getByRole('button', { name: 'حذف old.pdf' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'فتح old.pdf' })).toBeNull())
    expect(rows.map((row) => row.id)).toEqual(['a1'])
    expect(screen.queryByRole('button', { name: ar.common.undo })).toBeNull()
  })

  it('says each file that was uploaded', async () => {
    signedIn(counterMe(['customers.view', 'prescriptions.create']))
    list()
    server.use(
      http.post(url('/api/customers/c1/attachments'), () => HttpResponse.json({ data: file() }, { status: 201 })),
    )
    const { user } = open('?tab=attachments')
    await screen.findByText(ar.customers.attachments.empty)

    const input = screen.getByLabelText<HTMLInputElement>(ar.customers.attachments.upload, { selector: 'input' })
    await user.upload(input, [
      new File(['%PDF'], 'one.pdf', { type: 'application/pdf' }),
      new File(['%PDF'], 'two.pdf', { type: 'application/pdf' }),
    ])

    expect(await screen.findByText('تم رفع one.pdf')).toBeTruthy()
    expect(await screen.findByText('تم رفع two.pdf')).toBeTruthy()
  })

  it('shows the file icon when a thumbnail does not load', async () => {
    signedIn(counterMe(['customers.view']))
    list(file({ mime: 'image/jpeg', original_name: 'eye.jpg' }))
    server.use(
      http.get(url('/api/attachments/a1/url'), () =>
        HttpResponse.json({ data: { url: 'https://shop.test/files/a1', expires_at: 'x' } }),
      ),
    )
    open('?tab=attachments')

    const button = await screen.findByRole('button', { name: 'فتح eye.jpg' })
    const image = await waitFor(() => {
      const found = button.querySelector('img')
      if (!found) throw new Error('no thumbnail yet')
      return found
    })
    fireEvent.error(image)

    await waitFor(() => expect(button.querySelector('img')).toBeNull())
    expect(button.querySelector('svg')).toBeTruthy()
  })
})

describe('with a warehouse as the active branch', () => {
  const recorder = () => counterMe(['customers.view', 'customers.manage', 'prescriptions.create'])

  it('offers no new prescription, and keeps the customer’s own actions', async () => {
    signedIn(inWarehouse(recorder()))
    open()
    await header()

    expect(screen.queryByRole('link', { name: ar.customers.page.newPrescription })).toBeNull()
    expect(screen.getByRole('button', { name: ar.common.edit })).toBeTruthy()
  })

  it('offers it in a shop', async () => {
    signedIn(recorder())
    open()
    await header()

    expect(screen.getByRole('link', { name: ar.customers.page.newPrescription })).toBeTruthy()
  })
})
