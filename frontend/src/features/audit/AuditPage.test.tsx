import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import i18n from '@/i18n'
import ar from '@/i18n/ar.json'
import en from '@/i18n/en.json'
import { maadi, makeMe, nasrCity, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { searchOf } from '@/test/search'
import { listQuery, paged } from '@/test/paged'
import { option as pickOption, picker } from '@/test/pick'
import { server, url } from '@/test/server'
import { filtersButton, moreFilters } from '@/test/filters'

import type { AuditEvent } from './api'
import { EVENTS } from './events'

const event = (over: Partial<AuditEvent>): AuditEvent => ({
  id: 'e1',
  occurred_at: '2026-12-26T22:30:00+00:00',
  actor_name: 'حاتم',
  branch_id: maadi.id,
  event: 'branch.updated',
  subject_label: 'فرع المعادي',
  data: {},
  reason: null,
  ...over,
})
const page = (data: unknown[], options?: Parameters<typeof paged>[1]) => paged(data, options)

/** Serves the trail, and collects the query string of each read. */
function trail(answer: (query: URLSearchParams) => Response = () => page([event({})])) {
  const reads: Record<string, string>[] = []
  server.use(
    http.get(url('/api/audit-events'), ({ request }) => {
      expect(request.headers.get('X-Branch-Id')).toBeNull()
      const query = new URL(request.url).searchParams
      reads.push(listQuery(request))
      return answer(query)
    }),
  )
  return reads
}

const open = () => renderApp(<AppRoutes />, { route: '/audit' })
const row = async (name: string) => (await screen.findByRole('cell', { name })).closest('tr')!

/** The date filter's trigger, whatever range it shows. */
/** The "Filters" popover (branch and dates), when open. */
const morePanel = () => document.querySelector<HTMLElement>(`[role="dialog"][aria-label="${ar.list.moreFilters}"]`)
const dates = () =>
  within(morePanel() ?? screen.getByRole('group', { name: ar.audit.filters })).getByRole('button', {
    name: new RegExp(`^${ar.list.dates}`),
  })
/** Opens the date range, behind "Filters". */
async function openDates(view: ReturnType<typeof open>) {
  if (!morePanel()) await view.user.click(filtersButton())
  await view.user.click(dates())
}
/** A day in the open calendar. */
const day = (date: string) => document.querySelector<HTMLElement>(`[data-day="${date}"] button`)!

async function choose(view: ReturnType<typeof open>, label: string, option: string) {
  // The header has a branch picker of the same name.
  const filters = await screen.findByRole('group', { name: ar.audit.filters })
  const inView =
    within(filters).queryByRole('combobox', { name: label }) ?? within(filters).queryByRole('button', { name: label })
  // The branch is behind "Filters".
  const scope = inView ? filters : (morePanel() ?? (await moreFilters(view.user)))
  await view.user.click(picker(label, scope))
  await view.user.click(await pickOption(option))
}

beforeEach(() => {
  // 09:00 on 27 December in Cairo: "today" for the date filter.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-27T07:00:00Z'))
  signedIn(makeMe())
  const listed = [maadi, nasrCity].map((branch) => ({ ...branch, phone: null, address: null, is_active: true }))
  server.use(
    http.get(url('/api/branches'), () => page(listed)),
    http.get(url('/api/users'), () => page([{ id: 'u9', name: 'سارة' }])),
  )
})

afterEach(() => void vi.useRealTimers())

describe('activity log', () => {
  it('names catalog events and opens a product from its row', async () => {
    signedIn(makeMe({ permissions: ['audit.view', 'products.view'] }))
    trail(() =>
      page([event({ event: 'product.archived', subject_type: 'product', subject_id: 'p1', subject_label: 'راي بان' })]),
    )
    open()

    const found = await row('حاتم')
    expect(within(found).getByText(ar.audit.events.product.archived)).toBeTruthy()
    expect(within(found).getByRole('link', { name: 'راي بان' }).getAttribute('href')).toBe('/products/p1')
  })

  it('shows who did what, where, and when in Cairo', async () => {
    trail()
    open()

    const found = await row('حاتم')
    expect(within(found).getByText(ar.audit.events.branch.updated)).toBeTruthy()
    expect(within(found).getAllByText('فرع المعادي').length).toBeGreaterThan(0)
    expect(await within(found).findByText(maadi.name)).toBeTruthy()
    // 22:30 UTC is past midnight in Cairo.
    expect(found.textContent).toMatch(/27.*12:30/)
  })

  it('falls back to the raw name of an unknown event', async () => {
    trail(() => page([event({ event: 'sale.voided' })]))
    open()

    expect(within(await row('حاتم')).getByText('sale.voided')).toBeTruthy()
  })

  it('has words for every event it offers', () => {
    for (const name of EVENTS) expect(i18n.exists(`audit.events.${name}`), name).toBe(true)
  })

  it('offers and names every customer, family, prescription and attachment event', async () => {
    const added = [
      ...['customer.created', 'customer.updated', 'customer.archived', 'customer.restored', 'customer.exported'],
      ...['family.member_added', 'family.member_moved', 'family.member_removed', 'family.holder_changed'],
      ...['family.renamed', 'prescription.created', 'prescription.corrected'],
      ...['attachment.uploaded', 'attachment.removed'],
    ]
    expect(EVENTS).toEqual(expect.arrayContaining(added))
    trail(() => page(added.map((name, index) => event({ id: `e${index}`, event: name }))))
    open()

    await screen.findAllByText('حاتم')
    for (const name of added) expect(screen.queryByText(name), name).toBeNull()
  })

  it('says why a sign-in failed', async () => {
    trail(() => page([event({ event: 'auth.login_failed', data: { code: 'invalid_credentials' } })]))
    const view = open()
    await view.user.click(within(await row('حاتم')).getByRole('button', { name: ar.audit.details }))

    expect(screen.getByRole('rowheader', { name: ar.audit.reason })).toBeTruthy()
    expect(screen.getByText(ar.errors.invalid_credentials)).toBeTruthy()
  })

  it('sends the chosen filters', async () => {
    const reads = trail()
    const view = open()
    await row('حاتم')
    expect(reads).toEqual([{}])

    await choose(view, ar.audit.branch, nasrCity.name)
    await choose(view, ar.audit.actor, 'سارة')
    await choose(view, ar.audit.event, ar.audit.events.auth.login)
    await openDates(view)
    await view.user.click(day('2026-12-01'))
    await view.user.click(day('2026-12-27'))

    await waitFor(() =>
      expect(reads.at(-1)).toEqual({
        branch_id: nasrCity.id,
        actor_id: 'u9',
        event: 'auth.login',
        from: '2026-12-01',
        to: '2026-12-27',
      }),
    )
  })

  it('does not send a date from before the log began', async () => {
    const reads = trail()
    renderApp(<AppRoutes />, { route: '/audit?from=0002-12-01&to=2026-12-27' })
    await row('حاتم')

    expect(reads).toEqual([{ to: '2026-12-27' }])
  })

  it('turns to the next page, and starts over when a filter changes', async () => {
    const reads = trail((query) =>
      query.get('page') === '2'
        ? page([event({ id: 'e2', actor_name: 'سارة' })], { total: 16, page: 2 })
        : page([event({})], { total: 16 }),
    )
    const view = open()
    await view.user.click(await screen.findByRole('button', { name: ar.list.page.replace('{{page}}', '2') }))

    expect(await row('سارة')).toBeTruthy()
    expect(reads.at(-1)).toEqual({ page: '2' })

    await choose(view, ar.audit.branch, maadi.name)
    await waitFor(() => expect(reads.at(-1)).toEqual({ branch_id: maadi.id }))
  })

  it('opens what changed, in words', async () => {
    trail(() =>
      page([
        event({
          event: 'user.updated',
          data: {
            before: { name: 'سارة', branch_ids: [maadi.id], permissions_grant: [] },
            after: { name: 'سارة علي', branch_ids: [maadi.id, nasrCity.id], permissions_grant: ['audit.view'] },
          },
        }),
      ]),
    )
    const view = open()
    const button = within(await row('حاتم')).getByRole('button', { name: ar.audit.details })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await view.user.click(button)

    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('سارة علي')).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: ar.audit.fields.branch_ids })).toBeTruthy()
    expect(
      screen.getByText(new Intl.ListFormat('ar', { type: 'unit' }).format([maadi.name, nasrCity.name])),
    ).toBeTruthy()
    expect(screen.getByText(ar.permissions.audit.view)).toBeTruthy()
  })

  it('names starter roles in the UI language when the trail kept their slug, else as stored', async () => {
    await i18n.changeLanguage('en')
    trail(() =>
      page([
        event({
          id: 'e1',
          event: 'user.updated',
          subject_label: 'سارة',
          data: {
            before: { name: 'سارة', role_id: 'r2', role: 'كاشير', role_slug: 'cashier' },
            after: { name: 'سارة', role_id: 'r3', role: 'خزينة', role_slug: 'cashier' },
          },
        }),
        event({
          id: 'e2',
          actor_name: 'منى',
          event: 'role.updated',
          subject_label: 'المدير',
          data: { role_slug: 'owner' },
        }),
        event({ id: 'e3', actor_name: 'كريم', event: 'role.deleted', subject_label: 'كاشير', data: { name: 'كاشير' } }),
      ]),
    )
    const view = open()
    expect(await screen.findByRole('cell', { name: en.roles.defaults.owner })).toBeTruthy()
    expect(screen.getByRole('cell', { name: 'كاشير' })).toBeTruthy()

    await view.user.click(within(await row('حاتم')).getByRole('button', { name: en.audit.details }))
    expect(screen.getByText(en.roles.defaults.cashier)).toBeTruthy()
    expect(screen.getByText('خزينة')).toBeTruthy()
    expect(screen.queryByRole('rowheader', { name: 'role_slug' })).toBeNull()
  })

  it('has no actor filter without users.manage', async () => {
    signedIn(makeMe({ permissions: ['audit.view'] }))
    trail()
    open()
    await row('حاتم')

    expect(screen.queryByRole('combobox', { name: ar.audit.actor })).toBeNull()
  })

  it('says when there is nothing', async () => {
    trail(() => page([]))
    open()

    expect(await screen.findByText(ar.audit.empty)).toBeTruthy()
  })

  it('is closed without audit.view', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    open()

    expect(await screen.findByText(ar.errorPages.forbidden.title)).toBeTruthy()
  })
})

describe('filters in the URL, details and export', () => {
  const openAt = (route: string) =>
    renderApp(
      <>
        <AppRoutes />
        <Path />
      </>,
      { route },
    )

  it('keeps the filters in the URL, and clears them', async () => {
    const reads = trail()
    const view = openAt('/audit?event=auth.login_failed&from=2026-12-01')
    await row('حاتم')
    expect(reads[0]).toEqual({ event: 'auth.login_failed', from: '2026-12-01' })

    await choose(view, ar.audit.branch, nasrCity.name)
    await waitFor(() =>
      expect(searchOf(screen.getByTestId('path'))).toEqual({
        event: 'auth.login_failed',
        from: '2026-12-01',
        branch_id: nasrCity.id,
      }),
    )

    await view.user.click(screen.getAllByRole('button', { name: ar.list.clearFilters }).at(-1)!)
    await waitFor(() => expect(searchOf(screen.getByTestId('path'))).toEqual({}))
    await waitFor(() => expect(reads.at(-1)).toEqual({}))
  })

  it('puts a quick date range in the URL as Cairo days, and clears it', async () => {
    const reads = trail()
    const view = openAt('/audit')
    await row('حاتم')
    const path = () => searchOf(screen.getByTestId('path'))

    await openDates(view)
    await view.user.click(await screen.findByRole('button', { name: ar.list.last7 }))
    await waitFor(() => expect(path()).toEqual({ from: '2026-12-21', to: '2026-12-27' }))
    await waitFor(() => expect(reads.at(-1)).toEqual({ from: '2026-12-21', to: '2026-12-27' }))
    expect(dates().textContent).toBe('21 ديسمبر – 27 ديسمبر')

    await openDates(view)
    await view.user.click(await screen.findByRole('button', { name: ar.list.last30 }))
    await waitFor(() => expect(path()).toEqual({ from: '2026-11-28', to: '2026-12-27' }))

    await openDates(view)
    await view.user.click(await screen.findByRole('button', { name: ar.list.today }))
    await waitFor(() => expect(path()).toEqual({ from: '2026-12-27', to: '2026-12-27' }))
    expect(dates().textContent).toBe('27 ديسمبر')

    await openDates(view)
    await view.user.click(await screen.findByRole('button', { name: ar.list.clearDates }))
    // The unfiltered list was read first and is still cached, so only the URL changes.
    await waitFor(() => expect(path()).toEqual({}))
  })

  it('tells "nothing yet" from "nothing for these filters"', async () => {
    trail(() => page([]))
    const view = openAt('/audit?event=role.deleted')

    expect(await screen.findByText(ar.list.noResults)).toBeTruthy()
    await view.user.click(screen.getAllByRole('button', { name: ar.list.clearFilters }).at(-1)!)
    expect(await screen.findByText(ar.audit.empty)).toBeTruthy()
  })

  it('lights what changed, first, and leaves the rest quiet', async () => {
    trail(() =>
      page([
        event({
          event: 'branch.updated',
          data: { before: { name: 'المعادي', phone: '0227' }, after: { name: 'المعادي', phone: '0228' } },
        }),
      ]),
    )
    const view = openAt('/audit')
    await view.user.click(within(await row('حاتم')).getByRole('button', { name: ar.audit.details }))

    const sheet = await screen.findByRole('dialog', { name: ar.audit.events.branch.updated })
    const rows = within(sheet)
      .getAllByRole('rowheader')
      .map((header) => header.textContent)
    expect(rows).toEqual([ar.audit.fields.phone, ar.audit.fields.name])
    const phone = within(sheet).getByRole('rowheader', { name: ar.audit.fields.phone }).closest('tr')!
    expect(phone.textContent).toContain(ar.audit.changed)
    const name = within(sheet).getByRole('rowheader', { name: ar.audit.fields.name }).closest('tr')!
    expect(name.textContent).not.toContain(ar.audit.changed)
  })

  describe('export', () => {
    const clicked: HTMLAnchorElement[] = []
    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:audit')
      URL.revokeObjectURL = vi.fn()
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push(this)
      })
    })
    afterEach(() => {
      vi.restoreAllMocks()
      clicked.length = 0
    })

    it('downloads the trail with the filters on screen', async () => {
      trail()
      let asked: Record<string, string> | null = null
      server.use(
        http.get(url('/api/audit/export'), ({ request }) => {
          asked = Object.fromEntries(new URL(request.url).searchParams)
          return new HttpResponse('a,b', {
            headers: { 'Content-Disposition': "attachment; filename*=UTF-8''audit-2026-12-27.csv" },
          })
        }),
      )
      const view = openAt('/audit?branch_id=b2&from=0002-01-01&to=2026-12-27')
      await row('حاتم')

      await view.user.click(screen.getByRole('button', { name: ar.list.export }))

      await waitFor(() => expect(clicked).toHaveLength(1))
      // A half-typed year is not sent, as in the list.
      expect(asked).toEqual({ branch_id: 'b2', to: '2026-12-27' })
      expect(clicked[0]!.download).toBe('audit-2026-12-27.csv')
    })
  })
})
