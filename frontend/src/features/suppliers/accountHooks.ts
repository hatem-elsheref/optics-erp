/** A supplier's account: statement, purchases, prices, outstanding receipts, payments and returns. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/api/queryKeys'
import { allPages } from '@/lib/allPages'

import {
  getOutstanding,
  getPrices,
  getPurchases,
  getStatement,
  listPayments,
  listReturns,
  recordPayment,
  voidPayment,
  type PaymentBody,
  type Range,
} from './api'

type PageQuery = { page?: string; per_page?: string }

const account = queryKeys.suppliers.account

export const useStatement = (id: string, query: Range & PageQuery) =>
  useQuery({
    queryKey: account(id, 'statement', query),
    queryFn: ({ signal }) => getStatement(id, query, signal),
    placeholderData: keepPreviousData,
  })

export const usePurchases = <Row>(id: string, query: Range & PageQuery & { group: string }) =>
  useQuery({
    queryKey: account(id, 'purchases', query),
    queryFn: ({ signal }) => getPurchases<Row>(id, query, signal),
    placeholderData: keepPreviousData,
  })

export const usePrices = (id: string, query: { q?: string } & PageQuery) =>
  useQuery({
    queryKey: account(id, 'prices', query),
    queryFn: ({ signal }) => getPrices(id, query, signal),
    placeholderData: keepPreviousData,
  })

export const useOutstanding = (id: string, query: PageQuery) =>
  useQuery({
    queryKey: account(id, 'outstanding', query),
    queryFn: ({ signal }) => getOutstanding(id, query, signal),
    placeholderData: keepPreviousData,
  })

/** Every receipt with something left, oldest first: what a payment may be picked onto. */
export const useAllOutstanding = (id: string) =>
  useQuery({
    queryKey: account(id, 'outstanding', { all: true }),
    queryFn: ({ signal }) => allPages((page) => getOutstanding(id, { page: String(page), per_page: '100' }, signal)),
  })

export const usePayments = (supplierId: string, query: PageQuery) =>
  useQuery({
    queryKey: queryKeys.supplierPayments.list({ paged: true, supplier_id: supplierId, ...query }),
    queryFn: ({ signal }) => listPayments({ supplier_id: supplierId, ...query }, signal),
    placeholderData: keepPreviousData,
  })

export const useReturns = (supplierId: string, query: PageQuery) =>
  useQuery({
    queryKey: queryKeys.supplierReturns.list({ paged: true, supplier_id: supplierId, ...query }),
    queryFn: ({ signal }) => listReturns({ supplier_id: supplierId, ...query }, signal),
    placeholderData: keepPreviousData,
  })

/**
 * A payment moves the balance, the statement, what is left on receipts (here and on the purchases screens, in every
 * branch) and the payments list. Not awaited.
 */
function usePaymentRefresh() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: queryKeys.suppliers.all() })
    void client.invalidateQueries({ queryKey: queryKeys.supplierPayments.all() })
    void client.invalidateQueries({ predicate: queryKeys.inEveryBranch('receipts') })
  }
}

/**
 * The dialog shows the failure itself (it knows which row each sent pick came from). No idempotency key on the server:
 * the dialog guards a second press.
 */
export function useRecordPayment() {
  const refresh = usePaymentRefresh()
  return useMutation({
    mutationFn: ({ body, branchId }: { body: PaymentBody; branchId: string }) => recordPayment(body, branchId),
    meta: { done: 'suppliers.payment.saved', handlesError: true },
    onSuccess: refresh,
  })
}

/** `already_void` and a payment of another branch (404) toast by themselves. */
export function useVoidPayment() {
  const refresh = usePaymentRefresh()
  return useMutation({
    mutationFn: ({ id, reason, branchId }: { id: string; reason: string; branchId: string }) =>
      voidPayment(id, reason, branchId),
    meta: { done: 'suppliers.payments.voided' },
    onSuccess: refresh,
  })
}
