import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { queryKeys } from '@/api/queryKeys'
import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { csrf, makeMe, signedIn } from '@/test/me'
import { Path } from '@/test/Path'
import { renderApp } from '@/test/render'
import { rowAction, rowMenu } from '@/test/rowMenu'
import { searchOf } from '@/test/search'
import { server, url } from '@/test/server'

import type { Branch } from './api'

const maadi: Branch = {
  id: 'b1',
  code: 'MAA',
  name: 'المعادي',
  phone: '0227501234',
  address: 'شارع 9',
  is_active: true,
}
const closed: Branch = { id: 'b3', code: 'ZAM', name: 'الزمالك', phone: null, address: null, is_active: false }

const page = (data: Branch[], next: string | null = null) => HttpResponse.json({ data, meta: { next_cursor: next } })

const list = (...branches: Branch[]) => server.use(http.get(url('/api/branches'), () => page(branches)))

const refuse = (field: string, code: string, params: Record<string, unknown> = {}) =>
  HttpResponse.json({ message: 'no', errors: { [field]: [{ code, params }] } }, { status: 422 })

const open = () => renderApp(<AppRoutes />, { route: '/branches' })

const row = async (name: string) => (await screen.findByRole('cell', { name })).closest('tr')!
const button = (name: string, scope: HTMLElement = document.body) => within(scope).queryByRole('button', { name })
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)

beforeEach(() => void server.use(csrf()))

describe('branches list', () => {
  beforeEach(() => void signedIn())

  it('lists the branches with their status', async () => {
    list(maadi, closed)
    open()

    const first = await row(maadi.name)
    expect(within(first).getByText('MAA').getAttribute('dir')).toBe('ltr')
    expect(within(first).getByText(maadi.phone!)).toBeTruthy()
    expect(within(first).getByText(ar.branches.active)).toBeTruthy()
    expect(within(await row(closed.name)).getByText(ar.branches.inactive)).toBeTruthy()
    expect(button(ar.common.loadMore)).toBeNull()
  })

  it('loads the next page by its cursor', async () => {
    server.use(
      http.get(url('/api/branches'), ({ request }) =>
        new URL(request.url).searchParams.get('cursor') === 'abc' ? page([closed]) : page([maadi], 'abc'),
      ),
    )
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.common.loadMore }))

    expect(await row(closed.name)).toBeTruthy()
    expect(await row(maadi.name)).toBeTruthy()
    expect(button(ar.common.loadMore)).toBeNull()
  })

  it('keeps the focus on "load more" while it loads, and asks once', async () => {
    let asked = 0
    server.use(
      http.get(url('/api/branches'), async ({ request }) => {
        if (!new URL(request.url).searchParams.has('cursor')) return page([maadi], 'abc')
        asked += 1
        await delay('infinite')
      }),
    )
    const { user } = open()
    const more = await screen.findByRole('button', { name: ar.common.loadMore })

    await user.click(more)
    await waitFor(() => expect(more.getAttribute('aria-disabled')).toBe('true'))
    await user.click(more)

    expect(more.hasAttribute('disabled')).toBe(false)
    expect(document.activeElement).toBe(more)
    expect(asked).toBe(1)
  })

  it('says there are none', async () => {
    list()
    open()

    expect(await screen.findByText(ar.branches.empty)).toBeTruthy()
  })

  it('offers a retry when the list fails', async () => {
    let down = true
    server.use(http.get(url('/api/branches'), () => (down ? HttpResponse.error() : page([maadi]))))
    const { user } = open()
    expect(await screen.findByText(ar.errors.network)).toBeTruthy()

    down = false
    await user.click(screen.getByRole('button', { name: ar.common.retry }))

    expect(await row(maadi.name)).toBeTruthy()
  })
})

describe('what each person may do', () => {
  it('hides "add" and "activate" without branches.all', async () => {
    signedIn(makeMe({ permissions: ['branches.manage'] }))
    list(maadi, closed)
    const { user } = open()

    const first = await row(maadi.name)
    expect(button(ar.branches.add)).toBeNull()
    expect(await rowMenu(user, first)).toEqual([ar.common.edit, ar.branches.deactivate])
    expect(await rowMenu(user, await row(closed.name))).toEqual([ar.common.edit])
    // Only one's own open branches are listed, so there is no status filter.
    expect(screen.queryByRole('radiogroup', { name: ar.branches.status })).toBeNull()
  })

  it('offers everything with both permissions', async () => {
    signedIn()
    list(maadi, closed)
    const { user } = open()

    expect(await rowMenu(user, await row(closed.name))).toEqual([ar.common.edit, ar.branches.activate])
    expect(button(ar.branches.add)).toBeTruthy()
  })
})

describe('adding and editing', () => {
  beforeEach(() => void signedIn())

  async function add() {
    const view = open()
    await view.user.click(await screen.findByRole('button', { name: ar.branches.add }))
    return view
  }

  it('creates a branch, then reads the list and the person again', async () => {
    let branches = [maadi]
    let body: unknown
    let meReads = 0
    server.use(
      http.get(url('/api/auth/me'), () => {
        meReads += 1
        return HttpResponse.json({ data: makeMe() })
      }),
      http.get(url('/api/branches'), () => page(branches)),
      http.post(url('/api/branches'), async ({ request }) => {
        body = await request.json()
        expect(request.headers.get('X-Branch-Id')).toBeNull()
        branches = [maadi, { ...closed, is_active: true }]
        return HttpResponse.json({ data: branches[1] }, { status: 201 })
      }),
    )
    const { user, client } = await add()
    // The staff list shows branch names, so it is read again too.
    client.setQueryData(queryKeys.users.list(), [])

    await user.type(field(ar.branches.code), 'zam')
    await user.type(field(ar.branches.name), closed.name)
    await user.click(screen.getByRole('button', { name: ar.common.save }))

    expect(await row(closed.name)).toBeTruthy()
    expect(body).toEqual({ code: 'zam', name: closed.name, phone: null, address: null })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await screen.findByText(ar.common.saved)).toBeTruthy()
    await waitFor(() => expect(meReads).toBe(2))
    expect(client.getQueryState(queryKeys.users.list())?.isInvalidated).toBe(true)
  })

  it('closes once saved, without waiting for the list to be read again', async () => {
    let saved = false
    server.use(
      http.get(url('/api/branches'), async () => {
        if (saved) await delay('infinite')
        return page([maadi])
      }),
      http.post(url('/api/branches'), () => {
        saved = true
        return HttpResponse.json({ data: closed }, { status: 201 })
      }),
    )
    const { user } = await add()

    await user.type(field(ar.branches.code), 'ZAM')
    await user.type(field(ar.branches.name), closed.name)
    await user.click(screen.getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('checks the fields before sending', async () => {
    list(maadi)
    const { user } = await add()

    await user.type(field(ar.branches.code), 'a b')
    await user.click(screen.getByRole('button', { name: ar.common.save }))

    expect(await screen.findByText(ar.errors.alpha_dash)).toBeTruthy()
    expect(screen.getByText(ar.errors.required)).toBeTruthy()
  })

  it('says the branch limit is reached and keeps the form', async () => {
    list(maadi)
    server.use(http.post(url('/api/branches'), () => refuse('branch', 'limit_branches', { max: 3 })))
    const { user } = await add()

    await user.type(field(ar.branches.code), 'ZAM')
    await user.type(field(ar.branches.name), closed.name)
    await user.click(screen.getByRole('button', { name: ar.common.save }))

    expect(await screen.findByText(ar.errors.limit_branches.replace('{{max}}', '3'))).toBeTruthy()
    expect(field(ar.branches.name).value).toBe(closed.name)
  })

  it('shows a taken code under the field', async () => {
    list(maadi)
    server.use(http.post(url('/api/branches'), () => refuse('code', 'unique')))
    const { user } = await add()

    await user.type(field(ar.branches.code), 'MAA')
    await user.type(field(ar.branches.name), 'x')
    await user.click(screen.getByRole('button', { name: ar.common.save }))

    expect(await screen.findByText(ar.errors.unique)).toBeTruthy()
    expect(field(ar.branches.code).getAttribute('aria-invalid')).toBe('true')
    expect(field(ar.branches.code).disabled).toBe(false)
  })

  it('can still be closed when the save is waiting for a connection', async () => {
    list(maadi)
    const { user } = await add()
    await user.type(field(ar.branches.code), 'ZAM')
    await user.type(field(ar.branches.name), closed.name)

    onlineManager.setOnline(false)
    try {
      await user.click(screen.getByRole('button', { name: ar.common.save }))
      await user.keyboard('{Escape}')

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    } finally {
      onlineManager.setOnline(true)
    }
  })

  it('edits from the row with Enter and gives the focus back', async () => {
    list(maadi)
    const { user } = open()
    const first = await row(maadi.name)

    first.focus()
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('dialog', { name: ar.branches.edit })).toBeTruthy()
    expect(field(ar.branches.code).value).toBe('MAA')
    expect(field(ar.branches.phone).value).toBe(maadi.phone)

    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(first))
  })

  it('locks the code once the server says documents carry it', async () => {
    list(maadi)
    const bodies: unknown[] = []
    server.use(
      http.put(url('/api/branches/b1'), async ({ request }) => {
        const body = (await request.json()) as { code: string }
        bodies.push(body)
        return body.code === 'MAA' ? HttpResponse.json({ data: maadi }) : refuse('code', 'code_locked')
      }),
    )
    const { user } = open()
    await rowAction(user, await row(maadi.name), ar.common.edit)

    await user.clear(field(ar.branches.code))
    await user.type(field(ar.branches.code), 'NEW')
    await user.click(screen.getByRole('button', { name: ar.common.save }))

    const message = await screen.findByText(ar.errors.code_locked)
    const code = field(ar.branches.code)
    expect(code.disabled).toBe(true)
    expect(code.value).toBe('MAA')
    expect(code.getAttribute('aria-describedby')).toBe(message.id)
    await waitFor(() => expect(document.activeElement).toBe(field(ar.branches.name)))

    await user.click(screen.getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bodies[1]).toEqual({ code: 'MAA', name: maadi.name, phone: maadi.phone, address: maadi.address })
  })
})

describe('closing and reopening', () => {
  beforeEach(() => void signedIn())

  it('deactivates without opening the form, also from the keyboard', async () => {
    let branch = maadi
    server.use(
      http.get(url('/api/branches'), () => page([branch])),
      http.post(url('/api/branches/b1/deactivate'), () => {
        branch = { ...maadi, is_active: false }
        return HttpResponse.json({ data: branch })
      }),
    )
    const { user } = open()
    const trigger = within(await row(maadi.name)).getByRole('button')

    trigger.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('menuitem', { name: ar.branches.deactivate }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: ar.branches.deactivate }))

    expect(await within(await row(maadi.name)).findByText(ar.branches.inactive)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  const title = ar.branches.deactivateTitle.replace('{{name}}', maadi.name)

  async function askToDeactivate() {
    list(maadi)
    let sent = 0
    server.use(
      http.post(url('/api/branches/b1/deactivate'), () => {
        sent += 1
        return HttpResponse.json({ data: { ...maadi, is_active: false } })
      }),
    )
    const view = open()
    const opener = await rowAction(view.user, await row(maadi.name), ar.branches.deactivate)
    const dialog = await screen.findByRole('dialog', { name: title })
    return { ...view, opener, dialog, sent: () => sent }
  }

  it('asks before deactivating, and cancel sends nothing', async () => {
    const { user, opener, dialog, sent } = await askToDeactivate()
    expect(within(dialog).queryByText(ar.branches.deactivateNoReopen, { exact: false })).toBeNull()

    await user.click(within(dialog).getByRole('button', { name: ar.common.cancel }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(opener))
    expect(sent()).toBe(0)
  })

  it('deactivates once confirmed', async () => {
    const { user, dialog, sent } = await askToDeactivate()

    await user.click(within(dialog).getByRole('button', { name: ar.branches.deactivate }))

    await waitFor(() => expect(sent()).toBe(1))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('warns someone who could not reopen it', async () => {
    signedIn(makeMe({ permissions: ['branches.manage'] }))
    const { dialog } = await askToDeactivate()

    expect(within(dialog).getByText(ar.branches.deactivateNoReopen, { exact: false })).toBeTruthy()
  })

  it('keeps the focus on the row menu while it works, and sends once', async () => {
    list(closed)
    let sent = 0
    server.use(
      http.post(url('/api/branches/b3/activate'), async () => {
        sent += 1
        await delay('infinite')
      }),
    )
    const { user } = open()
    const trigger = await rowAction(user, await row(closed.name), ar.branches.activate)
    await waitFor(() => expect(document.activeElement).toBe(trigger))

    await user.click(trigger)
    const activate = await screen.findByRole('menuitem', { name: ar.branches.activate })
    expect(activate.getAttribute('aria-disabled')).toBe('true')
    await user.click(activate)

    expect(activate.hasAttribute('disabled')).toBe(false)
    expect(sent).toBe(1)
  })

  it('says why a branch cannot be reopened', async () => {
    list(closed)
    server.use(http.post(url('/api/branches/b3/activate'), () => refuse('branch', 'limit_branches', { max: 2 })))
    const { user } = open()

    await rowAction(user, await row(closed.name), ar.branches.activate)

    expect(await screen.findByText(ar.errors.limit_branches.replace('{{max}}', '2'))).toBeTruthy()
  })
})

describe('search, filters and sort', () => {
  beforeEach(() => void signedIn())

  /** Serves the list, and collects the query string of each read. */
  function reads(answer: (query: URLSearchParams) => Branch[] = () => [maadi, closed]) {
    const seen: Record<string, string>[] = []
    server.use(
      http.get(url('/api/branches'), ({ request }) => {
        const query = new URL(request.url).searchParams
        seen.push(Object.fromEntries(query))
        return page(answer(query))
      }),
    )
    return seen
  }

  const openWithPath = (route = '/branches') =>
    renderApp(
      <>
        <AppRoutes />
        <Path />
      </>,
      { route },
    )

  it('searches once typing pauses, and keeps it in the URL', async () => {
    const seen = reads()
    const { user } = openWithPath()
    await row(maadi.name)

    await user.type(screen.getByRole('searchbox', { name: ar.branches.search }), 'maa')

    await waitFor(() => expect(seen.at(-1)).toEqual({ q: 'maa' }))
    // One read for the page, one for the whole word: not one per key.
    expect(seen).toHaveLength(2)
    expect(searchOf(screen.getByTestId('path'))).toEqual({ q: 'maa' })
  })

  it('reads the search and filters from the URL', async () => {
    const seen = reads()
    openWithPath('/branches?q=zam&status=inactive&sort=-name')
    await row(maadi.name)

    expect(seen[0]).toEqual({ q: 'zam', status: 'inactive', sort: '-name' })
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: ar.branches.search }).value).toBe('zam')
    expect(screen.getByRole('radio', { name: ar.branches.inactive }).getAttribute('aria-checked')).toBe('true')
  })

  it('filters by status, and clears every filter at once', async () => {
    const seen = reads()
    const { user } = openWithPath('/branches?q=ma&sort=name')
    await row(maadi.name)
    expect(screen.getAllByRole('button', { name: ar.list.clearFilters })).toHaveLength(1)

    await user.click(screen.getByRole('radio', { name: ar.branches.active }))
    await waitFor(() => expect(seen.at(-1)).toEqual({ q: 'ma', status: 'active', sort: 'name' }))

    await user.click(screen.getByRole('button', { name: ar.list.clearFilters }))

    // The sort is how to read the list, not a filter: it stays.
    await waitFor(() => expect(seen.at(-1)).toEqual({ sort: 'name' }))
    expect(screen.queryByRole('button', { name: ar.list.clearFilters })).toBeNull()
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: ar.branches.search }).value).toBe('')
  })

  it('sorts from the column headers', async () => {
    const seen = reads()
    const { user } = openWithPath()
    await row(maadi.name)
    const code = screen.getByRole('columnheader', { name: new RegExp(ar.branches.code) })
    // The default order is by code.
    expect(code.getAttribute('aria-sort')).toBe('ascending')

    await user.click(within(code).getByRole('button'))
    await waitFor(() => expect(seen.at(-1)).toEqual({ sort: '-code' }))
    expect(code.getAttribute('aria-sort')).toBe('descending')

    const name = screen.getByRole('columnheader', { name: new RegExp(ar.branches.name) })
    await user.click(within(name).getByRole('button'))
    await waitFor(() => expect(seen.at(-1)).toEqual({ sort: 'name' }))
    expect(name.getAttribute('aria-sort')).toBe('ascending')
    expect(code.getAttribute('aria-sort')).toBe('none')
  })

  it('tells "none yet" from "no results"', async () => {
    reads(() => [])
    const { user } = openWithPath('/branches?q=nothing')

    expect(await screen.findByText(ar.list.noResults)).toBeTruthy()
    expect(screen.queryByText(ar.branches.empty)).toBeNull()

    await user.click(within(screen.getByText(ar.list.noResults).parentElement!).getByRole('button'))

    expect(await screen.findByText(ar.branches.empty)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: ar.branches.add })).toHaveLength(2)
  })

  it('says how many are shown', async () => {
    reads()
    openWithPath()

    expect(await screen.findByText(ar.common.shown.replace('{{count}}', '2'))).toBeTruthy()
  })
})
