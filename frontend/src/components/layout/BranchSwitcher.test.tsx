import { useQuery } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'
import { RequireAuth } from '@/features/auth/RequireAuth'
import ar from '@/i18n/ar.json'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { maadi, makeMe, nasrCity, signedIn } from '@/test/me'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

import { BranchSwitcher } from './BranchSwitcher'

const stock = queryKeys.branchDomain('stock')

function Stock() {
  const branchId = useActiveBranch()
  const { data } = useQuery({
    queryKey: stock.list(branchId!),
    queryFn: ({ signal }) => apiJson<{ data: string }>('/api/stock', { branchId: branchId!, signal }),
    enabled: branchId !== null,
  })
  return <p data-testid="stock">{data?.data}</p>
}

const screenWithSwitcher = () =>
  renderApp(
    <Routes>
      <Route element={<RequireAuth />}>
        <Route
          index
          element={
            <>
              <BranchSwitcher />
              <Stock />
            </>
          }
        />
      </Route>
    </Routes>,
  )

const shown = () => screen.getByTestId('stock').textContent

describe('BranchSwitcher', () => {
  it('lists the allowed branches, and switching refetches for the new one and is remembered', async () => {
    signedIn()
    server.use(
      http.get(url('/api/stock'), async ({ request }) => {
        const branch = request.headers.get('X-Branch-Id')
        if (branch === 'b2') await delay(50)
        return HttpResponse.json({ data: `stock of ${branch}` })
      }),
    )
    const { user } = screenWithSwitcher()
    await waitFor(() => expect(shown()).toBe('stock of b1'))

    await user.click(screen.getByRole('combobox', { name: ar.shell.branch }))
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['المعادي', 'مدينة نصر'])
    await user.click(options[1]!)

    // Nothing of the old branch is left on screen while the new one loads.
    expect(shown()).toBe('')
    await waitFor(() => expect(shown()).toBe('stock of b2'))
    expect(localStorage.getItem('optics.branch.u1')).toBe('b2')
  })

  it('says which branch is a warehouse, on the card and in the list', async () => {
    signedIn(makeMe({ branches: [maadi, { ...nasrCity, kind: 'warehouse' }] }))
    server.use(http.get(url('/api/stock'), () => HttpResponse.json({ data: 'ok' })))
    const { user } = screenWithSwitcher()

    const trigger = await screen.findByRole('combobox', { name: ar.shell.branch })
    expect(within(trigger).queryByText(ar.branches.kinds.warehouse)).toBeNull()
    await user.click(trigger)
    const [shop, warehouse] = await screen.findAllByRole('option')
    expect(within(shop!).queryByText(ar.branches.kinds.warehouse)).toBeNull()
    expect(within(warehouse!).getByText(ar.branches.kinds.warehouse)).toBeTruthy()
    await user.click(warehouse!)

    expect(within(trigger).getByText(ar.branches.kinds.warehouse)).toBeTruthy()
  })

  it('starts on the remembered branch', async () => {
    localStorage.setItem('optics.branch.u1', 'b2')
    signedIn()
    server.use(http.get(url('/api/stock'), () => HttpResponse.json({ data: 'ok' })))
    screenWithSwitcher()

    const trigger = await screen.findByRole('combobox', { name: ar.shell.branch })

    expect(trigger.textContent).toContain('مدينة نصر')
  })

  it('is hidden with one branch', async () => {
    signedIn(makeMe({ branches: [maadi] }))
    server.use(http.get(url('/api/stock'), () => HttpResponse.json({ data: 'ok' })))
    screenWithSwitcher()

    await waitFor(() => expect(shown()).toBe('ok'))

    expect(screen.queryByRole('combobox')).toBeNull()
  })
})
