import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { branchStore } from '@/lib/branchStore'
import { csrf, makeMe, maadi, nasrCity, signedIn } from '@/test/me'
import { option, pick, picker } from '@/test/pick'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { lookupOf } from '@/test/stock'
import { transferOf, warehouse } from '@/test/transfers'
import { ar } from '@/test/words'

const words = ar.transfers.form
const open = () => renderApp(<AppRoutes />, { route: '/stock/transfers/new' })
const scanField = () => screen.findByPlaceholderText<HTMLInputElement>(ar.placeholders.scan)
const quantity = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^كمية راي بان RB5154/ })
const send = () => screen.getByRole('button', { name: words.send })
const switchTo = (id: string) => act(() => branchStore.set(id))
const isolated = (text: string) => `\u2068${text}\u2069`

describe('the branch a transfer is sent from', () => {
  let sent: string[]
  let looked: string[]

  beforeEach(() => {
    sent = []
    looked = []
    signedIn(makeMe({ permissions: ['products.view', 'stock.transfer'] }))
    server.use(
      csrf(),
      http.get(url('/api/stock/transfer-destinations'), () => HttpResponse.json({ data: [warehouse] })),
      // المعادي holds 2, مدينة نصر 9.
      http.get(url('/api/variants/lookup'), ({ request }) => {
        const branch = request.headers.get('X-Branch-Id') ?? ''
        looked.push(branch)
        return HttpResponse.json({ data: lookupOf({ quantity_here: branch === 'b1' ? 2 : 9 }) })
      }),
      http.post(url('/api/stock/transfers'), ({ request }) => {
        sent.push(request.headers.get('X-Branch-Id') ?? '')
        return HttpResponse.json({ data: transferOf() }, { status: 201 })
      }),
      http.get(url('/api/stock/transfers/t1'), () => HttpResponse.json({ data: transferOf() })),
    )
  })

  it('stays the one the form opened in after a switch: banner, lookups, cap and send', async () => {
    const { user, router } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))
    await pick(user, words.to, warehouse.name)

    await switchTo('b2')
    const banner = await screen.findByText(words.openedIn.replace('{{branch}}', isolated(maadi.name)))
    expect(banner).toBeTruthy()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('2'))
    expect(looked).toEqual(['b1', 'b1'])

    await user.clear(quantity())
    await user.type(quantity(), '3')
    await user.click(send())
    const line = screen.getByRole('listitem', { name: /راي بان RB5154/ })
    expect(await within(line).findByText(ar.errors.stock_insufficient.replace('{{available}}', '2'))).toBeTruthy()
    expect(sent).toEqual([])

    await user.clear(quantity())
    await user.type(quantity(), '2')
    await user.click(send())
    await waitFor(() => expect(router.state.location.pathname).toBe('/stock/transfers/t1'))
    expect(sent).toEqual(['b1'])
  })

  it('starts over in the live branch, empty, asking first when something was scanned', async () => {
    const { user } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))

    await switchTo('b2')
    const again = await screen.findByRole('button', {
      name: ar.common.startOver.replace('{{branch}}', isolated(nasrCity.name)),
    })
    await user.click(again)
    const ask = await screen.findByRole('alertdialog')
    await user.click(within(ask).getByRole('button', { name: ar.unsaved.discard }))

    await waitFor(() => expect(screen.queryByRole('button', { name: again.textContent ?? '' })).toBeNull())
    expect(screen.queryByRole('listitem', { name: /راي بان RB5154/ })).toBeNull()
    expect(screen.getByText(words.from.replace('{{branch}}', nasrCity.name))).toBeTruthy()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(looked.at(-1)).toBe('b2'))
  })

  it('sends the same ref when a failed transfer is sent again', async () => {
    const refs: string[] = []
    server.use(
      http.post(url('/api/stock/transfers'), async ({ request }) => {
        refs.push(((await request.json()) as { client_ref: string }).client_ref)
        return refs.length === 1
          ? HttpResponse.json({ message: 'down' }, { status: 500 })
          : HttpResponse.json({ data: transferOf() }, { status: 201 })
      }),
    )
    const { user, router } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))
    await pick(user, words.to, warehouse.name)
    await user.click(send())
    await waitFor(() => expect(refs).toHaveLength(1))
    await user.click(send())

    await waitFor(() => expect(router.state.location.pathname).toBe('/stock/transfers/t1'))
    expect(refs[0]).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/)
    expect(refs[1]).toBe(refs[0])
  })

  it('lets Start over wait while a send is on its way', async () => {
    server.use(http.post(url('/api/stock/transfers'), () => new Promise(() => {})))
    const { user } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))
    await pick(user, words.to, warehouse.name)
    await switchTo('b2')
    const again = await screen.findByRole('button', {
      name: ar.common.startOver.replace('{{branch}}', isolated(nasrCity.name)),
    })

    await user.click(send())
    await waitFor(() => expect(again.getAttribute('aria-disabled')).toBe('true'))
    await user.click(again)

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByRole('listitem', { name: /راي بان RB5154/ })).toBeTruthy()
  })

  it('says when the branches could not come, and tries again', async () => {
    let calls = 0
    server.use(
      http.get(url('/api/stock/transfer-destinations'), () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ message: 'down' }, { status: 500 })
          : HttpResponse.json({ data: [warehouse] })
      }),
    )
    const { user } = open()
    expect(await screen.findByText(words.destinationsFailed)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: ar.common.retry }))
    await waitFor(() => expect(screen.queryByText(words.destinationsFailed)).toBeNull())
    await user.click(picker(words.to))
    expect(await option(warehouse.name)).toBeTruthy()
  })
})
