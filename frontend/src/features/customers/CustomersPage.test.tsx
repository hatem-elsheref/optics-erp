import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { counterMe, customerOf, customerRow, listCustomers } from '@/test/customers'
import { csrf, makeMe, signedIn } from '@/test/me'
import { listQuery, paged } from '@/test/paged'
import { Path } from '@/test/Path'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { rowAction, rowMenu } from '@/test/rowMenu'
import { searchOf } from '@/test/search'
import { server, url } from '@/test/server'
import { moreFilters } from '@/test/filters'

const ahmed = customerRow()
const foreign = customerRow({
  id: 'c2',
  code: 'C-2026-000002',
  name: 'جون سميث',
  mobile: '+442079460958',
  mobile_verified: false,
  family: { id: 'f1', size: 3 },
  last_exam_on: '2025-01-10',
  next_exam_due_on: '2026-01-10',
})

const open = (route = '/customers') =>
  renderApp(
    <>
      <AppRoutes />
      <Path />
    </>,
    { route },
  )

const row = async (name: string) => (await screen.findByText(name)).closest('tr')!
const clearButton = () => screen.getByRole('button', { name: ar.list.clearFilters })

beforeEach(() => {
  server.use(csrf())
  signedIn(counterMe())
})

describe('customers list', () => {
  it('lists name and code, the phone left to right, family size and dates', async () => {
    listCustomers(ahmed, foreign)
    open()

    const first = await row(ahmed.name)
    expect(within(first).getByText(ahmed.code).getAttribute('dir')).toBe('ltr')
    expect(within(first).getByText(ahmed.mobile!).getAttribute('dir')).toBe('ltr')
    expect(within(first).queryByText(ar.customers.unverified)).toBeNull()
    expect(within(first).getByText(ahmed.created_branch.name)).toBeTruthy()

    const second = await row(foreign.name)
    expect(within(second).getByText(ar.customers.unverified)).toBeTruthy()
    expect(within(second).getByText('3')).toBeTruthy()
  })

  it('marks an overdue exam in the warning tone', async () => {
    listCustomers(ahmed, foreign)
    open()

    const late = within(await row(foreign.name)).getByText(ar.customers.overdue)
    expect(late.closest('[data-tone]')?.getAttribute('data-tone')).toBe('overdue')
    expect(within(await row(ahmed.name)).queryByText(ar.customers.overdue)).toBeNull()
  })

  it('filters on the server, with "clear filters" disabled until something is set', async () => {
    const asked: Record<string, string>[] = []
    server.use(
      http.get(url('/api/customers'), ({ request }) => {
        asked.push(listQuery(request))
        return paged([ahmed])
      }),
    )
    const { user } = open()
    await row(ahmed.name)
    expect(clearButton()).toHaveProperty('disabled', true)

    await pick(user, ar.customers.due, ar.customers.dueOverdue)
    await waitFor(() => expect(asked.at(-1)).toEqual({ due: 'overdue' }))
    await pick(user, ar.customers.status, ar.customers.archivedOnly)
    // The family filter is used less: behind "Filters".
    await pick(user, ar.customers.family, ar.customers.withFamily, await moreFilters(user))
    // The picker's list closes on its pick; then Escape closes the "Filters" panel, which has its own Clear.
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: ar.list.moreFilters })).toBeNull())
    await waitFor(() => expect(asked.at(-1)).toEqual({ due: 'overdue', has_family: '1', archived: '1' }))
    expect(clearButton()).toHaveProperty('disabled', false)

    await user.click(clearButton())
    // The unfiltered first page is still cached: the URL says the filters are gone.
    await waitFor(() => expect(searchOf(screen.getByTestId('path'))).toEqual({}))
    expect(clearButton()).toHaveProperty('disabled', true)
  })

  it('sends the search to the server and shows its answer as it is', async () => {
    const asked: string[] = []
    server.use(
      http.get(url('/api/customers'), ({ request }) => {
        const q = new URL(request.url).searchParams.get('q') ?? ''
        asked.push(q)
        // The server folds Arabic and phone forms: what it answers is shown, even if it does not contain the text.
        return paged(q ? [foreign] : [ahmed])
      }),
    )
    const { user } = open()
    await row(ahmed.name)

    await user.type(screen.getByRole('searchbox', { name: ar.customers.search }), '0101')

    expect(await row(foreign.name)).toBeTruthy()
    expect(asked.at(-1)).toBe('0101')
  })

  it('opens the customer on Enter', async () => {
    listCustomers(ahmed)
    server.use(http.get(url(`/api/customers/${ahmed.id}`), () => HttpResponse.json({ data: customerOf() })))
    const { user } = open()

    ;(await row(ahmed.name)).focus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe(`/customers/${ahmed.id}`))
  })

  it('archives after a confirmation that names the customer, and restores in one step', async () => {
    const archivedRow = customerRow({ id: 'c3', name: 'منى سعيد', archived_at: '2026-12-01T10:00:00+02:00' })
    listCustomers(ahmed, archivedRow)
    const calls: string[] = []
    server.use(
      http.post(url('/api/customers/:id/:action'), ({ params, request }) => {
        calls.push(`${String(params.action)} ${String(params.id)} ${request.headers.get('X-Branch-Id')}`)
        return HttpResponse.json({ data: customerOf({ id: String(params.id) }) })
      }),
    )
    const { user } = open()

    expect(await rowMenu(user, await row(archivedRow.name))).toEqual([ar.customers.open, ar.customers.restore])
    await rowAction(user, await row(ahmed.name), ar.customers.archive)
    const dialog = await screen.findByRole('dialog', {
      name: ar.customers.archiveTitle.replace('{{name}}', ahmed.name),
    })
    await user.click(within(dialog).getByRole('button', { name: ar.customers.archive }))
    await rowAction(user, await row(archivedRow.name), ar.customers.restore)

    await waitFor(() => expect(calls).toEqual(['archive c1 b1', 'restore c3 b1']))
  })

  it('offers no add or row actions to someone who may only look', async () => {
    signedIn(counterMe(['customers.view']))
    listCustomers(ahmed)
    const { user } = open()

    expect(await rowMenu(user, await row(ahmed.name))).toEqual([ar.customers.open])
    expect(screen.queryByRole('button', { name: ar.customers.add })).toBeNull()
  })

  it('is in the menu right after home for those who may see customers', async () => {
    listCustomers()
    open()
    const menu = within((await screen.findAllByRole('navigation', { name: ar.nav.label }))[0]!)
    const names = menu.getAllByRole('link').map((link) => link.textContent)
    expect(names.indexOf(ar.nav.customers)).toBe(names.indexOf(ar.nav.home) + 1)
  })

  it('is forbidden without customers.view', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    open()
    expect(await screen.findByRole('heading', { level: 1, name: ar.errorPages.forbidden.title })).toBeTruthy()
    expect(screen.queryByRole('link', { name: ar.nav.customers })).toBeNull()
  })
})

describe('command palette', () => {
  it('finds a customer by what is typed and opens them', async () => {
    const asked: string[] = []
    server.use(
      http.get(url('/api/customers'), ({ request }) => {
        const q = new URL(request.url).searchParams.get('q') ?? ''
        asked.push(q)
        return paged(q ? [foreign] : [ahmed])
      }),
      http.get(url(`/api/customers/${foreign.id}`), () =>
        HttpResponse.json({ data: customerOf({ id: foreign.id, name: foreign.name }) }),
      ),
    )
    const { user } = open()
    await row(ahmed.name)

    await user.keyboard('{Control>}k{/Control}')
    const palette = within(await screen.findByRole('dialog', { name: ar.command.title }))
    await user.keyboard('7946')

    await user.click(await palette.findByRole('option', { name: new RegExp(foreign.name) }))

    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe(`/customers/${foreign.id}`))
    expect(asked).toContain('7946')
  })

  it('never shows matches for text that is no longer typed', async () => {
    server.use(
      http.get(url('/api/customers'), ({ request }) => {
        const q = new URL(request.url).searchParams.get('q') ?? ''
        return paged(q ? [foreign] : [ahmed])
      }),
    )
    const { user } = open()
    await row(ahmed.name)

    await user.keyboard('{Control>}k{/Control}')
    const palette = within(await screen.findByRole('dialog', { name: ar.command.title }))
    await user.keyboard('7946')
    expect(await palette.findByRole('option', { name: new RegExp(foreign.name) })).toBeTruthy()

    await user.keyboard('{Backspace}{Backspace}{Backspace}')
    expect(palette.queryByRole('option', { name: new RegExp(foreign.name) })).toBeNull()
    await user.keyboard('{Backspace}')
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(palette.queryByRole('option', { name: new RegExp(foreign.name) })).toBeNull()
  })

  it('opens the new-customer form', async () => {
    listCustomers(ahmed)
    const { user } = open('/')
    await screen.findByRole('heading', { level: 1 })

    await user.keyboard('{Control>}k{/Control}')
    const palette = within(await screen.findByRole('dialog', { name: ar.command.title }))
    await user.click(palette.getByRole('option', { name: ar.command.newCustomer }))

    expect(await screen.findByRole('dialog', { name: ar.customers.add })).toBeTruthy()
    expect(screen.getByTestId('path').textContent).toBe('/customers')
  })
})
