import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import { branchStore } from '@/lib/branchStore'
import { stockMe } from '@/test/catalog'
import { csrf, maadi, nasrCity, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { lookupOf } from '@/test/stock'

const name = 'راي بان RB5154'
const open = () => renderApp(<AppRoutes />, { route: '/stock/adjustments/new' })
const scanField = () => screen.findByPlaceholderText<HTMLInputElement>(ar.placeholders.scan)
const quantity = () => screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^كمية ${name}`) })
const switchTo = (id: string) => act(() => branchStore.set(id))
const isolated = (text: string) => `\u2068${text}\u2069`
const banner = ar.adjustment.openedIn.replace('{{branch}}', isolated(maadi.name))
const startOver = ar.common.startOver.replace('{{branch}}', isolated(nasrCity.name))

describe('the branch an adjustment is recorded in', () => {
  let sent: string[]
  let looked: string[]

  beforeEach(() => {
    sent = []
    looked = []
    signedIn(stockMe(['products.view', 'stock.adjust']))
    server.use(
      csrf(),
      http.get(url('/api/variants/lookup'), ({ request }) => {
        looked.push(request.headers.get('X-Branch-Id') ?? '')
        return HttpResponse.json({ data: lookupOf() })
      }),
      http.post(url('/api/stock/adjustments'), ({ request }) => {
        sent.push(request.headers.get('X-Branch-Id') ?? '')
        return HttpResponse.json({ data: { id: 'a1' } }, { status: 201 })
      }),
      http.get(url('/api/stock/adjustments/a1'), () => new Promise(() => {})),
    )
  })

  it('stays the one the form opened in after a switch: banner, header, lookups and save', async () => {
    const { user, router } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))

    await switchTo('b2')
    expect(await screen.findByText(banner)).toBeTruthy()
    expect(screen.getByText(ar.adjustment.newHint.replace('{{branch}}', maadi.name))).toBeTruthy()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('2'))
    await user.click(screen.getByRole('button', { name: ar.adjustment.save }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/stock/adjustments/a1'))
    expect(looked).toEqual(['b1', 'b1'])
    expect(sent).toEqual(['b1'])
  })

  it('starts over in the live branch, empty, after asking', async () => {
    const { user } = open()
    await user.type(await scanField(), '2000000000015{Enter}')
    await waitFor(() => expect(quantity().value).toBe('1'))

    await switchTo('b2')
    await user.click(await screen.findByRole('button', { name: startOver }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: ar.unsaved.discard }))

    await waitFor(() => expect(screen.queryByText(banner)).toBeNull())
    expect(screen.queryByRole('textbox', { name: new RegExp(`^كمية ${name}`) })).toBeNull()
    expect(screen.getByText(ar.adjustment.newHint.replace('{{branch}}', nasrCity.name))).toBeTruthy()
  })
})
