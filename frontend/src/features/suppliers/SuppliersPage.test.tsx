import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { ar } from '@/test/words'
import { csrf, makeMe, signedIn } from '@/test/me'
import { listQuery, paged } from '@/test/paged'
import { Path } from '@/test/Path'
import { pick } from '@/test/pick'
import { renderApp } from '@/test/render'
import { rowAction, rowMenu } from '@/test/rowMenu'
import { searchOf } from '@/test/search'
import { server, url } from '@/test/server'
import { buyerMe, listSuppliers, supplierOf } from '@/test/suppliers'

const nour = supplierOf()
const credit = supplierOf({ id: 's2', code: 'S-000002', name: 'المصرية للعدسات', balance: '-300.00', mobile: null })

const open = (route = '/suppliers') =>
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
  signedIn(buyerMe())
})

describe('suppliers list', () => {
  it('claims no meaning for a balance that is not a number', async () => {
    listSuppliers(supplierOf({ balance: 'n/a' }))
    open()

    const first = await row(nour.name)
    expect(within(first).getByText('—')).toBeTruthy()
    expect(within(first).queryByText(ar.suppliers.settled)).toBeNull()
  })

  it('shows code, phone and balance left to right, with what the balance means', async () => {
    listSuppliers(nour, credit)
    open()

    const first = await row(nour.name)
    expect(within(first).getByText(nour.code).getAttribute('dir')).toBe('ltr')
    expect(within(first).getByText(nour.mobile!).getAttribute('dir')).toBe('ltr')
    expect(within(first).getByText('1,250.00').getAttribute('dir')).toBe('ltr')
    expect(within(first).getByText(ar.suppliers.owed)).toBeTruthy()
    const second = await row(credit.name)
    expect(within(second).getByText('−300.00')).toBeTruthy()
    expect(within(second).getByText(ar.suppliers.credit)).toBeTruthy()
  })

  it('filters on the server, "clear filters" last and disabled until something is set; the sort is no filter', async () => {
    const asked: Record<string, string>[] = []
    server.use(
      http.get(url('/api/suppliers'), ({ request }) => {
        asked.push(listQuery(request))
        return paged([nour])
      }),
    )
    const { user } = open()
    await row(nour.name)
    expect(clearButton()).toHaveProperty('disabled', true)
    const group = clearButton().closest('fieldset')!
    expect(within(group).getAllByRole('button').at(-1)).toBe(clearButton())

    await pick(user, ar.suppliers.sort, ar.suppliers.sorts.owed)
    await waitFor(() => expect(asked.at(-1)).toEqual({ sort: '-balance' }))
    expect(clearButton()).toHaveProperty('disabled', true)

    await pick(user, ar.suppliers.status, ar.suppliers.archivedOnly)
    await waitFor(() => expect(asked.at(-1)).toEqual({ sort: '-balance', archived: '1' }))
    expect(clearButton()).toHaveProperty('disabled', false)

    await user.click(clearButton())
    await waitFor(() => expect(searchOf(screen.getByTestId('path'))).toEqual({ sort: '-balance' }))
  })

  it('archives after a confirmation that names the supplier and their balance, with an Undo', async () => {
    listSuppliers(nour)
    const calls: string[] = []
    server.use(
      http.post(url('/api/suppliers/:id/:action'), ({ params, request }) => {
        calls.push(`${String(params.action)} ${String(params.id)} ${request.headers.get('X-Branch-Id')}`)
        return HttpResponse.json({ data: supplierOf() })
      }),
    )
    const { user } = open()

    await rowAction(user, await row(nour.name), ar.suppliers.archive)
    const dialog = await screen.findByRole('dialog', { name: ar.suppliers.archiveTitle.replace('{{name}}', nour.name) })
    expect(within(dialog).getByText(/1,250\.00/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: ar.suppliers.archive }))
    await user.click(await screen.findByRole('button', { name: ar.common.undo }))

    await waitFor(() => expect(calls).toEqual(['archive s1 b1', 'restore s1 b1']))
  })

  it('opens a new supplier on their page once saved', async () => {
    listSuppliers()
    const bodies: unknown[] = []
    server.use(
      http.post(url('/api/suppliers'), async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json({ data: supplierOf({ id: 's9' }) }, { status: 201 })
      }),
      http.get(url('/api/suppliers/s9'), () => HttpResponse.json({ data: supplierOf({ id: 's9' }) })),
    )
    const { user } = open()

    await user.click(await screen.findByRole('button', { name: ar.suppliers.add }))
    const sheet = await screen.findByRole('dialog', { name: ar.suppliers.add })
    await user.type(within(sheet).getByLabelText(ar.suppliers.name), 'الشروق')
    await user.click(within(sheet).getByRole('button', { name: ar.common.save }))

    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/suppliers/s9'))
    expect(bodies).toEqual([
      { name: 'الشروق', mobile: null, phone_alt: null, address: null, tax_id: null, notes: null },
    ])
  })

  it('offers no add or row actions to someone who may only look', async () => {
    signedIn(buyerMe(['suppliers.view']))
    listSuppliers(nour)
    const { user } = open()

    expect(await rowMenu(user, await row(nour.name))).toEqual([ar.suppliers.open])
    expect(screen.queryByRole('button', { name: ar.suppliers.add })).toBeNull()
  })

  it('is forbidden without suppliers.view, and missing from the menu', async () => {
    signedIn(makeMe({ permissions: ['users.manage'] }))
    open()
    expect(await screen.findByRole('heading', { level: 1, name: ar.errorPages.forbidden.title })).toBeTruthy()
    expect(screen.queryByRole('link', { name: ar.nav.suppliers })).toBeNull()
  })
})
