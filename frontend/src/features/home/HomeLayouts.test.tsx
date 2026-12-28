import { screen, waitFor, within } from '@testing-library/react'
import { http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { getAppearance, setAppearance, type HomeLayout } from '@/lib/appearance'
import { bareDashboard, emptyDashboard, fullDashboard, NOW, secondBranch, serveDashboard } from '@/test/dashboard'
import { csrf, makeMe, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

const open = (route = '/') =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )
const h1 = () => screen.findByRole('heading', { level: 1 })
const layout = (name: HomeLayout) => setAppearance({ homeLayout: name })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  signedIn(makeMe({ name: 'أحمد سامي' }))
})
afterEach(() => vi.useRealTimers())

describe('choosing the layout', () => {
  it('is the brief on a new device', async () => {
    serveDashboard(fullDashboard())
    open()
    expect((await h1()).textContent).toBe('صباح يستحق نظرة في بصريات النور، و4 أمور تنتظرك.')
    expect(getAppearance().homeLayout).toBe('brief')
  })

  it('is chosen in Settings > Appearance, kept on this device, and put back by restore', async () => {
    server.use(csrf())
    serveDashboard(fullDashboard())
    const { user } = open('/settings/appearance')

    const cards = within(await screen.findByRole('radiogroup', { name: ar.homeLayout.title }))
    expect(cards.getAllByRole('radio')).toHaveLength(5)
    await user.click(cards.getByRole('radio', { name: ar.homeLayout.timeline }))
    expect(JSON.parse(localStorage.getItem('optics.appearance')!).homeLayout).toBe('timeline')

    await user.click(screen.getByRole('link', { name: ar.nav.home }))
    expect(await screen.findByRole('heading', { level: 2, name: ar.home.timeline.title })).toBeTruthy()

    await user.click(screen.getByRole('link', { name: ar.nav.settings }))
    await user.click(await screen.findByRole('button', { name: ar.settings.restore }))
    expect(getAppearance().homeLayout).toBe('brief')
  })

  it('switches from the home page itself', async () => {
    serveDashboard(fullDashboard())
    const { user } = open()
    await h1()

    await user.click(screen.getByRole('button', { name: ar.homeLayout.switch }))
    const choices = within(await screen.findByRole('radiogroup', { name: ar.homeLayout.title }))
    expect(choices.getByRole('radio', { name: ar.homeLayout.brief }).getAttribute('aria-checked')).toBe('true')
    await user.click(choices.getByRole('radio', { name: ar.homeLayout.branches }))

    expect(await screen.findByRole('heading', { level: 1, name: ar.home.branches.title })).toBeTruthy()
    expect(getAppearance().homeLayout).toBe('branches')
    await waitFor(() => expect(screen.queryByRole('radiogroup', { name: ar.homeLayout.title })).toBeNull())
  })
})

describe('brief', () => {
  it('writes the day as sentences with the way to each fix, and the plan beside', async () => {
    serveDashboard(fullDashboard())
    open()
    await h1()
    const needs = within(screen.getByRole('list', { name: ar.home.brief.needs }))
    expect(needs.getAllByRole('listitem')).toHaveLength(4)
    expect(needs.getByRole('link', { name: ar.home.say.reviewFailed }).getAttribute('href')).toBe(
      '/audit?event=auth.login_failed',
    )
    expect(needs.getByRole('link', { name: ar.home.say.setPassword }).getAttribute('href')).toBe('/users?view=requests')
    expect(screen.getByRole('heading', { level: 2, name: /ما حدث/ })).toBeTruthy()
    expect(screen.getByText(/دخل/).textContent).toContain('أحمد سامي ومنى عادل وكريم فتحي')
    expect(screen.getByRole('heading', { level: 2, name: ar.home.plan.title })).toBeTruthy()
  })

  it('says nothing it was not told when the blocks are left out', async () => {
    serveDashboard(bareDashboard())
    open()
    expect((await h1()).textContent).toBe('صباح هادئ في بصريات النور، ولا شيء ينتظرك.')
    expect(screen.getByText(ar.home.say.clear)).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2, name: /ما حدث/ })).toBeNull()
  })

  it('reads a new shop as a quiet day', async () => {
    serveDashboard(emptyDashboard())
    open()
    await h1()
    expect(screen.getAllByText(ar.home.say.quiet).length).toBeGreaterThan(0)
  })
})

describe('timeline', () => {
  beforeEach(() => layout('timeline'))

  it('puts the day in one sentence, then on the axis with its lanes and the run of failed attempts', async () => {
    serveDashboard(fullDashboard())
    open()
    expect((await h1()).textContent).toBe(
      'صباح الخير، أحمد — اليوم 10 أحداث في المحل، 4 محاولات دخول فاشلة تحتاج مراجعة، طلبا كلمة مرور ينتظرانك، وباقٍ 14 يومًا في التجربة.',
    )
    const lanes = within(screen.getByRole('list', { name: ar.home.timeline.title }))
    expect(lanes.getAllByRole('listitem').map((lane) => lane.textContent?.slice(0, 20))).toHaveLength(3)
    expect(screen.getByText(/3 محاولات فاشلة متتالية/)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: ar.home.timeline.latest })).toBeTruthy()
    expect(screen.getByRole('list', { name: ar.home.attention.title })).toBeTruthy()
  })

  it('shows attention and the plan only, without the activity log', async () => {
    serveDashboard({ ...fullDashboard(), today: undefined, activity: undefined })
    open()
    await h1()
    expect(screen.getByText(ar.home.timeline.noAudit)).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2, name: ar.home.timeline.latest })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: ar.home.plan.title })).toBeTruthy()
  })

  it('says a day with no events has none', async () => {
    serveDashboard(emptyDashboard())
    open()
    await h1()
    expect(screen.getAllByText(ar.home.timeline.empty).length).toBeGreaterThan(0)
  })
})

describe('launcher', () => {
  beforeEach(() => layout('launcher'))

  it('offers what needs the person and the actions, filters as they type, and runs the row on Enter', async () => {
    server.use(http.get(url('/api/branches'), () => paged([])))
    serveDashboard(fullDashboard())
    const { user } = open()
    expect((await h1()).textContent).toBe(ar.home.launcher.title)
    const input = screen.getByPlaceholderText(ar.home.launcher.placeholder)
    expect(screen.getByText(ar.home.launcher.needs)).toBeTruthy()
    expect(screen.getByRole('option', { name: /عيّن كلمة مرور مؤقتة/ })).toBeTruthy()
    expect(screen.getByText(ar.home.launcher.soonItems.invoice)).toBeTruthy()

    await user.click(input)
    await user.type(input, 'أضف فرع')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
    expect(screen.queryByText(ar.home.launcher.soon)).toBeNull()
    await user.keyboard('{Enter}')

    expect(await screen.findByTestId('path')).toHaveProperty('textContent', '/branches')
  })

  it('has only actions when nothing needs the person, and none it may not do', async () => {
    signedIn(makeMe({ permissions: ['audit.view'] }))
    serveDashboard(bareDashboard())
    open()
    await h1()
    expect(screen.queryByText(ar.home.launcher.needs)).toBeNull()
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      expect.stringContaining(ar.home.launcher.todayLog),
    ])
  })

  it('runs an action by its key when no field has the focus', async () => {
    serveDashboard(emptyDashboard())
    server.use(http.get(url('/api/roles'), () => paged([])))
    const { user } = open()
    await h1()
    ;(document.activeElement as HTMLElement | null)?.blur()
    await user.keyboard('r')
    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/roles'))
  })
})

describe('branches', () => {
  beforeEach(() => layout('branches'))

  it('draws each branch with who is in today, its attention, and the empty places the plan allows', async () => {
    serveDashboard(fullDashboard())
    open()
    const branch = within(await screen.findByRole('region', { name: /المعادي/ }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ar.home.branches.title)
    expect(branch.getByText('3 من 5')).toBeTruthy()
    expect(branch.getByText(ar.home.branches.notYet)).toBeTruthy()
    expect(branch.getByText(/3 محاولات فاشلة/)).toBeTruthy()
    expect(branch.getByText('4 محاولات دخول فاشلة في آخر 24 ساعة')).toBeTruthy()
    // Plan of 3, one active: two empty places.
    expect(screen.getAllByTestId('branch-slot')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'حدّد فرعًا لـيوسف علي' }).getAttribute('href')).toBe('/users/01JUSERYOUSSEF')
  })

  it('counts the empty places from the plan, and marks a switched-off branch', async () => {
    const data = fullDashboard()
    data.branches = { active: 1, max: 6 }
    data.branches_today = [...data.branches_today!, secondBranch()]
    serveDashboard(data)
    open()
    expect(await screen.findAllByTestId('branch-slot')).toHaveLength(3)
    expect(screen.getByText('ومكانان آخران')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: /مدينة نصر/ })).getByText(ar.home.branches.inactive)).toBeTruthy()
  })

  it('explains itself calmly to someone who does not manage staff, and shows the brief instead', async () => {
    signedIn(makeMe({ permissions: ['audit.view'] }))
    serveDashboard(bareDashboard())
    open()
    expect(await screen.findByText(ar.home.branches.noAccess)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('صباح هادئ في بصريات النور، ولا شيء ينتظرك.')
  })

  it('shows a new branch with no staff and no activity yet', async () => {
    serveDashboard(emptyDashboard())
    open()
    expect(await screen.findByText(ar.home.branches.noStaff)).toBeTruthy()
    expect(screen.getByText(ar.home.branches.pulseEmpty)).toBeTruthy()
    expect(screen.getAllByTestId('branch-slot')).toHaveLength(2)
  })
})

describe('loading and failing', () => {
  it.each(['brief', 'timeline', 'launcher', 'branches', 'classic'] as const)(
    '%s: keeps the switch while it loads, and offers a retry when it fails',
    async (name) => {
      layout(name)
      server.use(http.get(url('/api/dashboard'), () => new Response(null, { status: 500 })))
      open()
      expect(await screen.findByText(ar.home.error)).toBeTruthy()
      expect(screen.getByRole('button', { name: ar.common.retry })).toBeTruthy()
      expect(screen.getByRole('button', { name: ar.homeLayout.switch })).toBeTruthy()
    },
  )
})
