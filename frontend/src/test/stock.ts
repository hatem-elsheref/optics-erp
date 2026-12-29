import { http, HttpResponse } from 'msw'

import type { StockRow } from '@/features/stock/api'
import type { VariantLookup } from '@/lib/variants'

import { variantOf } from './catalog'
import { server, url } from './server'

export const lookupOf = (over: Partial<VariantLookup> = {}): VariantLookup => ({
  ...variantOf(),
  product: { id: 'p1', name: 'راي بان RB5154', kind: 'frame', brand: { id: 'br1', name: 'Ray-Ban' } },
  ...over,
})

/** A row of `GET /api/stock` as sent without `costs.view`. */
export const stockRow = (over: Partial<StockRow> = {}): StockRow => ({
  variant: { id: 'v1', sku: 'V-0000001', barcode: '2000000000015', label: 'Black C2 52□18-140' },
  product: {
    id: 'p1',
    code: 'P-2026-000001',
    name: 'راي بان RB5154',
    kind: 'frame',
    brand: { id: 'br1', name: 'Ray-Ban' },
  },
  quantity: 2,
  reorder_point: 3,
  status: 'low',
  location: null,
  branch_reorder_point: null,
  in_transit: 0,
  ...over,
})

/** `GET /api/variants/lookup` knows these by barcode; anything else is 404. */
export const lookupAnswers = (...variants: VariantLookup[]) => {
  const asked: string[] = []
  server.use(
    http.get(url('/api/variants/lookup'), ({ request }) => {
      const barcode = new URL(request.url).searchParams.get('barcode') ?? ''
      asked.push(barcode)
      const found = variants.find((variant) => variant.barcode === barcode)
      return found
        ? HttpResponse.json({ data: found })
        : HttpResponse.json({ message: 'no', errors: { request: [{ code: 'not_found' }] } }, { status: 404 })
    }),
  )
  return asked
}
