import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import { csrf, maadi, makeMe, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'
import { showTransfer, transferOf } from '@/test/transfers'
import { ar } from '@/test/words'

const view = ar.transfers.view
const open = () => renderApp(<AppRoutes />, { route: '/stock/transfers/t1' })
const heading = () => screen.findByRole('heading', { level: 1, name: /TR-MAA-2026-000001/ })
const button = (name: string) => screen.queryByRole('button', { name })

describe('a transfer', () => {
  let steps: { step: string; branch: string | null }[]

  beforeEach(() => {
    steps = []
    signedIn(makeMe({ permissions: ['products.view', 'stock.transfer'] }))
    server.use(
      csrf(),
      http.post(url('/api/stock/transfers/t1/:step'), ({ params, request }) => {
        steps.push({ step: String(params.step), branch: request.headers.get('X-Branch-Id') })
        const status = params.step === 'receive' ? 'received' : 'cancelled'
        return HttpResponse.json({ data: transferOf({ status }) })
      }),
    )
  })

  it('offers the source a cancel and no receive', async () => {
    showTransfer(transferOf())
    const { user } = open()
    await heading()
    expect(button(view.receive)).toBeNull()
    // The destination is one of this person's branches: say where to receive it.
    expect(screen.getByText(view.switchToReceive.replace('{{branch}}', 'مدينة نصر'))).toBeTruthy()

    await user.click(button(view.cancel)!)
    await user.click(await screen.findByRole('button', { name: view.cancel, hidden: false }))
    await waitFor(() => expect(steps).toEqual([{ step: 'cancel', branch: 'b1' }]))
  })

  it('says where to receive only when the destination is among the branches /me gives (branch-wide included)', async () => {
    // `/auth/me` lists every branch someone with branches.all may act in (MeResource → allowedBranchIds).
    signedIn(makeMe({ permissions: ['products.view', 'stock.transfer'], branches: [maadi] }))
    showTransfer(transferOf())
    open()
    await heading()
    expect(screen.queryByText(view.switchToReceive.replace('{{branch}}', 'مدينة نصر'))).toBeNull()
  })

  it('sends one request for two presses on the confirm in the same moment', async () => {
    showTransfer(transferOf())
    localStorage.setItem('optics.branch.u1', 'b2')
    const { user } = open()
    await heading()
    await user.click(button(view.receive)!)
    const confirm = await screen.findByRole('dialog')
    const yes = Array.from(confirm.querySelectorAll('button')).find((b) => b.textContent === view.receive)!
    fireEvent.click(yes)
    fireEvent.click(yes)

    await waitFor(() => expect(steps).toHaveLength(1))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(steps).toHaveLength(1)
  })

  it('offers the destination a receive, and two quick presses send one request', async () => {
    showTransfer(transferOf())
    localStorage.setItem('optics.branch.u1', 'b2')
    const { user } = open()
    await heading()
    expect(button(view.cancel)).toBeNull()

    await user.click(button(view.receive)!)
    const confirm = await screen.findByRole('dialog')
    const yes = Array.from(confirm.querySelectorAll('button')).find((b) => b.textContent === view.receive)!
    await user.dblClick(yes)

    await waitFor(() => expect(steps).toEqual([{ step: 'receive', branch: 'b2' }]))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(steps).toHaveLength(1)
  })

  it('says so when someone else received it first, and shows where it stands now', async () => {
    let reads = 0
    server.use(
      http.get(url('/api/stock/transfers/t1'), () => {
        reads += 1
        return HttpResponse.json({ data: transferOf({ status: reads === 1 ? 'sent' : 'received' }) })
      }),
      http.post(url('/api/stock/transfers/t1/receive'), () =>
        HttpResponse.json({ message: 'no', errors: { transfer: [{ code: 'not_in_transit' }] } }, { status: 422 }),
      ),
    )
    localStorage.setItem('optics.branch.u1', 'b2')
    const { user } = open()
    await heading()
    await user.click(button(view.receive)!)
    const confirm = await screen.findByRole('dialog')
    await user.click(Array.from(confirm.querySelectorAll('button')).find((b) => b.textContent === view.receive)!)

    expect(await screen.findByText(ar.errors.not_in_transit)).toBeTruthy()
    expect(await screen.findByText(ar.transfers.statuses.received)).toBeTruthy()
    expect(button(view.receive)).toBeNull()
  })

  it('offers nothing once received, and none of the costs without costs.view', async () => {
    showTransfer(
      transferOf({
        status: 'received',
        received_at: '2026-12-28T10:00:00+00:00',
        received_by: { id: 'u2', name: 'كريم' },
      }),
    )
    open()
    await heading()
    expect(button(view.receive)).toBeNull()
    expect(button(view.cancel)).toBeNull()
    expect(screen.queryByText(ar.stock.value)).toBeNull()
  })
})
