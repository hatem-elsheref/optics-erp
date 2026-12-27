import { useQuery } from '@tanstack/react-query'
import { act, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { branchStore } from '@/lib/branchStore'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

import { apiJson } from './http'
import { queryKeys } from './queryKeys'

const stock = queryKeys.branchDomain('stock')

/** The pattern for branch-scoped data: one id, given to both the key and the request. */
function Stock() {
  const branchId = useActiveBranch()
  const { data } = useQuery({
    queryKey: stock.list(branchId!),
    queryFn: ({ signal }) => apiJson<{ data: string }>('/api/stock', { branchId: branchId!, signal }),
    enabled: branchId !== null,
  })
  return <p>{data?.data}</p>
}

describe('branch-scoped data', () => {
  it('refetches each branch with its own header, whatever is active', async () => {
    const sent: (string | null)[] = []
    server.use(
      http.get(url('/api/stock'), ({ request }) => {
        sent.push(request.headers.get('X-Branch-Id'))
        return HttpResponse.json({ data: `stock of ${request.headers.get('X-Branch-Id')}` })
      }),
    )
    branchStore.set('A')
    const { client } = renderApp(<Stock />)
    await screen.findByText('stock of A')

    act(() => branchStore.set('B'))
    await screen.findByText('stock of B')
    await act(() => client.refetchQueries({ queryKey: stock.all('A') }))

    await waitFor(() => expect(sent).toEqual(['A', 'B', 'A']))
    expect(client.getQueryData(stock.list('A'))).toEqual({ data: 'stock of A' })
    expect(client.getQueryData(stock.list('B'))).toEqual({ data: 'stock of B' })
  })
})
