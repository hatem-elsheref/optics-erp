import { useQueryClient } from '@tanstack/react-query'
import type { UseFormReturn } from 'react-hook-form'

import { queryKeys } from '@/api/queryKeys'

import { lastPrices } from './api'
import type { ReceiptValues } from './receiptSchema'

/**
 * Starts a line's unit cost at what this supplier last invoiced for the item (`GET /suppliers/{id}/prices`). A cost
 * typed meanwhile is never replaced, and an answer for a supplier no longer chosen is dropped. Without an answer (no
 * history, or the read failed) the cost stays empty for the person to type: the server checks it either way.
 */
export function useLastPrices(form: UseFormReturn<ReceiptValues>) {
  const client = useQueryClient()

  const ask = async (supplierId: string, ids: string[]) => {
    try {
      const { data } = await client.fetchQuery({
        queryKey: queryKeys.suppliers.account(supplierId, 'prices', { variant_ids: ids }),
        queryFn: ({ signal }) => lastPrices(supplierId, ids, signal),
      })
      return data
    } catch {
      return []
    }
  }

  /** `untouched`: a line whose cost may be replaced (empty, or still the previous supplier's price). */
  const apply = async (ids: string[], untouched: (cost: string, last: string | undefined) => boolean) => {
    const supplierId = form.getValues('supplier_id')
    if (supplierId === '' || ids.length === 0) return
    const found = new Map((await ask(supplierId, ids)).map((price) => [price.variant_id, price]))
    if (form.getValues('supplier_id') !== supplierId) return
    form.getValues('lines').forEach((line, index) => {
      if (!ids.includes(line.variant_id) || !untouched(line.unit_cost, line.last?.cost)) return
      const price = found.get(line.variant_id)
      form.setValue(`lines.${index}.last`, price ? { cost: price.last_unit_cost, on: price.last_received_on } : null)
      form.setValue(`lines.${index}.unit_cost`, price?.last_unit_cost ?? '', { shouldDirty: true })
    })
  }

  return {
    /** New lines: an empty cost takes the last price. */
    fill: (ids: string[]) => void apply(ids, (cost) => cost === ''),
    /** Another supplier: lines still at the old one's price (or empty) take the new one's. */
    refill: () =>
      void apply(
        form.getValues('lines').map((line) => line.variant_id),
        (cost, last) => cost === '' || cost === last,
      ),
  }
}
