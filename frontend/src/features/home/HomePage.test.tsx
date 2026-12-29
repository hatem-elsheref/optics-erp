import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { setAppearance } from '@/lib/appearance'
import type { AuditEvent } from '@/lib/audit'
import { maadi, makeMe, nasrCity, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { listQuery, paged } from '@/test/paged'
import { server, url } from '@/test/server'

import type { Dashboard } from './api'

const event = (over: Partial<AuditEvent>): AuditEvent => ({
  id: 'e1',
  occurred_at: '2026-12-27T06:55:00+00:00',
  actor_name: 'حاتم',
  branch_id: maadi.id,
  event: 'user.created',
  subject_label: 'سارة',
  data: {},
  reason: null,
  ...over,
})

const full: Dashboard = {
  tenant: { name: 'نظارات النور', status: 'active', trial_ends_at: null },
  staff: { active: 4, max: 10 },
  branches: { active: 2, max: 3 },
  activity: {
    today: 12,
    failed_logins_24h: 3,
    latest: [
      event({}),
      event({ id: 'e2', event: 'auth.login_failed', actor_name: null, branch_id: null, subject_label: 'admin' }),
    ],
  },
  attention: [
    { code: 'trial_ending', params: { days: 7 } },
    { code: 'failed_logins', params: { count: 3 } },
    { code: 'users_without_branch', params: { count: 1 } },
    { code: 'limit_users_near', params: { active: 9, max: 10 } },
    { code: 'limit_branches_reached', params: { active: 3, max: 3 } },
    { code: 'something_new', params: {} },
  ],
}

const minimal: Dashboard = { tenant: full.tenant, attention: [] }

/** Serves the summary and checks it is asked shop-wide. */
function serve(...answers: (Dashboard | 'fail')[]) {
  let call = 0
  server.use(
    http.get(url('/api/dashboard'), ({ request }) => {
      expect(request.headers.get('X-Branch-Id')).toBeNull()
      const answer = answers[Math.min(call++, answers.length - 1)]
      if (answer === 'fail') return HttpResponse.json({ message: 'Server Error' }, { status: 500 })
      return HttpResponse.json({ data: answer })
    }),
  )
}

const open = () => renderApp(<AppRoutes />, { route: '/' })
const tiles = () => screen.findByRole('region', { name: ar.home.kpis })
const tile = async (label: string) =>
  within(await tiles())
    .getByText(label)
    .closest('a, div.group') as HTMLElement
const attention = () => screen.findByRole('list', { name: ar.home.attention.title })

beforeEach(() => {
  // 09:00 in Cairo.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-27T07:00:00Z'))
  signedIn(makeMe({ name: 'منى سعيد' }))
  // These are the classic dashboard's tests; the other layouts have theirs in layouts/.
  setAppearance({ homeLayout: 'classic' })
})

afterEach(() => vi.useRealTimers())

describe('home', () => {
  it('greets by the Cairo time of day and the first name, with the shop', async () => {
    serve(minimal)
    open()

    expect(await screen.findByRole('heading', { level: 1, name: 'صباح الخير، منى' })).toBeTruthy()
    expect(await screen.findByText('نظارات النور')).toBeTruthy()
  })

  it('says it is evening late at night in Cairo', async () => {
    vi.setSystemTime(new Date('2026-12-27T20:30:00Z'))
    serve(minimal)
    open()

    expect(await screen.findByRole('heading', { level: 1, name: 'مساء الخير، منى' })).toBeTruthy()
  })

  it('shows the trial in the greeting only in its last three days', async () => {
    const trial = (trial_ends_at: string): Dashboard => ({
      ...minimal,
      tenant: { ...minimal.tenant, status: 'trial', trial_ends_at },
    })
    serve(trial('2026-12-29T10:00:00Z'))
    const view = open()
    expect(await screen.findByText(/فترة تجريبية حتى .*2026/)).toBeTruthy()
    view.unmount()

    serve(trial('2027-01-03T10:00:00Z'))
    open()
    expect(await screen.findByText('نظارات النور')).toBeTruthy()
    expect(screen.queryByText(/فترة تجريبية حتى/)).toBeNull()
  })

  it('says in the greeting that the trial has ended', async () => {
    serve({ ...minimal, tenant: { ...minimal.tenant, status: 'trial', trial_ends_at: '2026-12-20T10:00:00Z' } })
    open()

    expect(await screen.findByText(ar.home.trialEnded)).toBeTruthy()
  })

  it('shows a tile for each block, linking to its screen', async () => {
    serve(full)
    open()

    expect((await tile(ar.home.kpi.staff)).getAttribute('href')).toBe('/users')
    expect(within(await tile(ar.home.kpi.staff)).getByText('4')).toBeTruthy()
    expect(within(await tile(ar.home.kpi.staff)).getByText('/ 10')).toBeTruthy()
    expect((await tile(ar.home.kpi.branches)).getAttribute('href')).toBe('/branches')
    expect((await tile(ar.home.kpi.today)).getAttribute('href')).toBe('/audit?from=2026-12-27&to=2026-12-27')
    expect(within(await tile(ar.home.kpi.today)).getByText('12')).toBeTruthy()
    expect((await tile(ar.home.kpi.failed)).getAttribute('href')).toBe('/audit?event=auth.login_failed')
  })

  it('leaves out the blocks the server left out', async () => {
    serve(minimal)
    open()

    expect(await screen.findByText(ar.home.attention.clearTitle)).toBeTruthy()
    expect(screen.queryByRole('region', { name: ar.home.kpis })).toBeNull()
    expect(screen.queryByRole('heading', { name: ar.home.activity.title })).toBeNull()
  })

  it('shows only the staff tile when only staff is sent', async () => {
    serve({ ...minimal, staff: { active: 9, max: 10 } })
    open()

    const staff = await tile(ar.home.kpi.staff)
    expect(within(staff).getByText(ar.home.kpi.nearLimit)).toBeTruthy()
    expect(within(await tiles()).queryByText(ar.home.kpi.branches)).toBeNull()
    expect(within(await tiles()).queryByText(ar.home.kpi.failed)).toBeNull()
  })

  it('warns about failed sign-ins from three', async () => {
    serve({ ...full, activity: { ...full.activity!, failed_logins_24h: 2 } })
    const view = open()
    expect(within(await tile(ar.home.kpi.failed)).queryByText(ar.home.kpi.failedHigh)).toBeNull()
    view.unmount()

    serve(full)
    open()
    expect(within(await tile(ar.home.kpi.failed)).getByText(ar.home.kpi.failedHigh)).toBeTruthy()
  })

  it('lists the latest activity in words, with the way to the log', async () => {
    serve(full)
    open()

    const latest = await screen.findByRole('list', { name: ar.home.activity.title })
    const rows = within(latest).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByText(ar.audit.events.user.created)).toBeTruthy()
    expect(rows[0]!.textContent).toContain('حاتم')
    expect(rows[0]!.textContent).toContain(maadi.name)
    expect(within(rows[0]!).getByText('قبل 5 دقائق')).toBeTruthy()
    expect(rows[1]!.textContent).toContain(ar.audit.events.auth.login_failed)
    expect(rows[1]!.textContent).toContain(ar.home.activity.shop)
    expect(screen.getByRole('link', { name: ar.home.activity.viewAll }).getAttribute('href')).toBe('/audit')
  })

  it('tells back-to-back repeats once, with how many, in proper Arabic plurals', async () => {
    const failed = (id: string) =>
      event({ id, event: 'auth.login_failed', actor_name: null, branch_id: null, subject_label: 'admin' })
    serve({
      ...full,
      activity: {
        ...full.activity!,
        latest: [
          failed('f1'),
          failed('f2'),
          failed('f3'),
          failed('f4'),
          event({ id: 'u1' }),
          event({ id: 'u2' }),
          event({ id: 'u3' }),
          failed('f5'),
          failed('f6'),
        ],
      },
    })
    open()

    const latest = await screen.findByRole('list', { name: ar.home.activity.title })
    const rows = within(latest).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.textContent).toContain('4 محاولات دخول فاشلة · admin')
    expect(rows[0]!.textContent).toContain(ar.home.activity.shop)
    expect(rows[1]!.textContent).toContain(`${ar.audit.events.user.created} (3 مرات)`)
    expect(rows[1]!.textContent).toContain(maadi.name)
    expect(rows[2]!.textContent).toContain('محاولتا دخول فاشلتان')
  })

  it('lists what needs attention with its figures and the way to fix it', async () => {
    serve(full)
    open()

    const items = within(await attention()).getAllByRole('listitem')
    expect(items).toHaveLength(5)
    // Home's one order: the day's work, then admin and security, then the plan (the trial before its limits).
    const fix = (item: HTMLElement) => within(item).getByRole('link').getAttribute('href')
    expect(items[0]!.textContent).toContain(ar.home.attention.failed_logins.replace('{{n}}', '3'))
    expect(fix(items[0]!)).toBe('/audit?event=auth.login_failed')
    expect(items[1]!.textContent).toContain(ar.home.attention.users_without_branch.replace('{{n}}', '1'))
    expect(fix(items[1]!)).toBe('/users')
    expect(items[2]!.textContent).toContain(ar.home.attention.trial_ending.replace('{{days}}', '7'))
    expect(within(items[2]!).queryByRole('link')).toBeNull()
    expect(items[3]!.textContent).toContain('9 من 10')
    expect(fix(items[3]!)).toBe('/users')
    expect(items[4]!.textContent).toContain('3 من 3')
    expect(fix(items[4]!)).toBe('/branches')
  })

  it('links waiting password requests to the staff screen’s requests', async () => {
    serve({ ...minimal, attention: [{ code: 'password_reset_requests', params: { count: 2 } }] })
    open()

    const [item] = within(await attention()).getAllByRole('listitem')
    expect(item!.textContent).toContain(ar.home.attention.password_reset_requests.replace('{{n}}', '2'))
    expect(
      within(item!).getByRole('link', { name: ar.home.attention.password_reset_requestsAction }).getAttribute('href'),
    ).toBe('/users?view=requests')
  })

  it('hides a fix the person may not open', async () => {
    signedIn(makeMe({ permissions: ['branches.all', 'audit.view'] }))
    serve({ ...minimal, attention: [{ code: 'limit_branches_reached', params: { active: 3, max: 3 } }] })
    open()

    const items = within(await attention()).getAllByRole('listitem')
    expect(within(items[0]!).queryByRole('link')).toBeNull()
  })

  it('opens the log already filtered from an attention item', async () => {
    serve(full)
    const reads: Record<string, string>[] = []
    const listed = [maadi, nasrCity].map((branch) => ({ ...branch, phone: null, address: null, is_active: true }))
    server.use(
      http.get(url('/api/audit-events'), ({ request }) => {
        reads.push(listQuery(request))
        return paged([])
      }),
      http.get(url('/api/branches'), () => paged(listed)),
      http.get(url('/api/users'), () => paged([])),
    )
    const { user } = open()

    await user.click(await screen.findByRole('link', { name: ar.home.attention.failed_loginsAction }))

    await waitFor(() => expect(reads.at(-1)).toEqual({ event: 'auth.login_failed' }))
  })

  it('offers to add staff only with users.manage', async () => {
    serve(minimal)
    const view = open()
    expect((await screen.findByRole('link', { name: ar.home.addStaff })).getAttribute('href')).toBe('/users')
    view.unmount()

    signedIn(makeMe({ permissions: ['audit.view'] }))
    open()
    await screen.findByText(ar.home.attention.clearTitle)
    expect(screen.queryByRole('link', { name: ar.home.addStaff })).toBeNull()
  })

  it('opens the add-staff form on the staff screen', async () => {
    serve(minimal)
    const empty = () => paged([])
    server.use(
      http.get(url('/api/users'), empty),
      http.get(url('/api/roles'), empty),
      http.get(url('/api/branches'), empty),
    )
    const { user } = open()

    await user.click(await screen.findByRole('link', { name: ar.home.addStaff }))

    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: ar.nav.users, hidden: true })).toBeTruthy()
  })

  it('shows the shape of the page while loading, then the content', async () => {
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    server.use(
      http.get(url('/api/dashboard'), async () => {
        await held
        return HttpResponse.json({ data: full })
      }),
    )
    open()

    expect(await screen.findByRole('status')).toBeTruthy()
    release()
    expect(await tiles()).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says when it could not load, and tries again', async () => {
    serve('fail', full)
    const { user } = open()

    expect(await screen.findByText(ar.home.error)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: ar.common.retry }))

    expect(await tiles()).toBeTruthy()
  })
})

describe('first steps', () => {
  const steps = () => screen.findByRole('region', { name: ar.onboarding.title })

  it('ticks what the shop already has, and can be put away for good', async () => {
    serve({ ...full, staff: { active: 1, max: 10 }, branches: { active: 2, max: 3 } })
    const { user, unmount } = open()
    const card = await steps()

    expect(
      within(card).getByText(ar.onboarding.progress.replace('{{done}}', '1').replace('{{total}}', '4')),
    ).toBeTruthy()
    expect(
      within(card).getByRole('link', { name: `${ar.onboarding.steps.branch} (${ar.onboarding.done})` }),
    ).toBeTruthy()
    expect(within(card).getByRole('link', { name: ar.onboarding.steps.staff }).getAttribute('href')).toBe('/users')

    await user.click(within(card).getByRole('button', { name: ar.onboarding.dismiss }))
    await waitFor(() => expect(screen.queryByRole('region', { name: ar.onboarding.title })).toBeNull())
    unmount()
    open()
    await tiles()
    expect(screen.queryByRole('region', { name: ar.onboarding.title })).toBeNull()
  })

  it('goes away by itself once every step is done', async () => {
    localStorage.setItem('optics.onboarding.rolesReviewed', '1')
    localStorage.setItem('optics.appearance', JSON.stringify({ mode: 'light', homeLayout: 'classic' }))
    serve(full)
    open()
    await tiles()
    expect(screen.queryByRole('region', { name: ar.onboarding.title })).toBeNull()
  })
})
