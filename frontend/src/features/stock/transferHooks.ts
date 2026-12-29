import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import { useActiveBranch } from '@/lib/useActiveBranch'

import {
  getTransfer,
  listDestinations,
  listTransfers,
  sendTransfer,
  stepTransfer,
  type Transfer,
  type TransferBody,
  type TransferQuery,
} from './transferApi'

/**
 * Transfers are keyed per branch (`branchDomain('transfers')`): one touches two branches, so a write refreshes every
 * branch's transfers, the stock of both sides (levels and `in_transit`) and the home page's incoming count.
 */
const transfers = queryKeys.branchDomain('transfers')
const stock = queryKeys.branchDomain('stock')
const destinations = queryKeys.branchDomain('transfer-destinations')

export function useTransfers(query: TransferQuery) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: transfers.list(branchId ?? '', { paged: true, ...query }),
    queryFn: ({ signal }) => listTransfers(query, branchId!, signal),
    enabled: branchId !== null,
    placeholderData: keepPreviousData,
  })
}

/** One transfer, seen from either of its branches. */
export function useTransfer(id: string) {
  const branchId = useActiveBranch()
  return useQuery({
    queryKey: transfers.detail(branchId ?? '', id),
    queryFn: async ({ signal }) => (await getTransfer(id, branchId ?? undefined, signal)).data,
    enabled: id !== '',
  })
}

/**
 * Where `branchId` may send: every other active branch of the shop. Its own key, so a transfer write (which refreshes
 * every branch's transfers) does not ask for it again.
 */
export function useDestinations(branchId: string | null) {
  return useQuery({
    queryKey: destinations.list(branchId ?? ''),
    queryFn: async ({ signal }) => (await listDestinations(branchId!, signal)).data,
    enabled: branchId !== null,
  })
}

function useTransferRefresh() {
  const client = useQueryClient()
  return (transfer: Pick<Transfer, 'from_branch' | 'to_branch'>) => {
    void client.invalidateQueries({ predicate: queryKeys.inEveryBranch('transfers') })
    void client.invalidateQueries({ queryKey: stock.all(transfer.from_branch.id) })
    void client.invalidateQueries({ queryKey: stock.all(transfer.to_branch.id) })
    void client.invalidateQueries({ queryKey: queryKeys.dashboard() })
  }
}

/** Sends from `branchId`. The form shows its own failures (`lines.<i>.quantity` `stock_insufficient`…). */
export function useSendTransfer() {
  const client = useQueryClient()
  const refresh = useTransferRefresh()
  return useMutation({
    mutationFn: ({ body, branchId }: { body: TransferBody; branchId: string }) => sendTransfer(body, branchId),
    meta: { handlesError: true },
    // The new transfer's page opens on the answer instead of a skeleton.
    onSuccess: ({ data }, { branchId }) => {
      client.setQueryData(transfers.detail(branchId, data.id), data)
      refresh(data)
    },
  })
}

/**
 * Receive or cancel. After a refusal (`not_in_transit`: someone else already received or cancelled it) the transfer is
 * read again, so the page shows where it stands.
 */
export function useTransferStep(transfer: Transfer) {
  const client = useQueryClient()
  const refresh = useTransferRefresh()
  return useMutation({
    mutationFn: ({ step, branchId }: { step: 'receive' | 'cancel'; branchId: string }) =>
      stepTransfer(transfer.id, step, branchId),
    meta: { handlesError: true },
    // The answer is the transfer as it now stands: shown at once, before the refetch.
    onSuccess: ({ data }, { branchId }) => client.setQueryData(transfers.detail(branchId, data.id), data),
    onSettled: () => refresh(transfer),
  })
}
