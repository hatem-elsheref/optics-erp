import { http, HttpResponse } from 'msw'

import type { LastPrice, Receipt, SupplierReturn } from '@/features/purchases/api'

import { maadi } from './me'
import { paged } from './paged'
import { server, url } from './server'

const item = (variant: string, name: string, barcode: string) => ({
  variant: { id: variant, sku: `V-${variant}`, barcode, label: 'Black' },
  product: { id: `p-${variant}`, code: `P-${variant}`, name, kind: 'frame' as const, archived_at: null },
})

/** Backend `ReceiptResource` as `purchases.manage` sees it: posted, two lines, unpaid. */
export const receiptOf = (over: Partial<Receipt> = {}): Receipt => ({
  id: 'r1',
  number: 'GRN-MAA-2026-000001',
  status: 'posted',
  payment_status: 'unpaid',
  supplier: { id: 's1', code: 'S-000001', name: 'النور للبصريات' },
  branch: { id: maadi.id, name: maadi.name, code: maadi.code },
  supplier_invoice_no: 'INV-77',
  supplier_invoice_date: null,
  received_on: '2026-12-01',
  subtotal: '1000.00',
  discount: '0.00',
  tax: '0.00',
  total: '1000.00',
  paid: '0.00',
  returned: '0.00',
  left: '1000.00',
  note: null,
  user: { id: 'u1', name: 'منى' },
  posted_by: { id: 'u1', name: 'منى' },
  posted_at: '2026-12-01T10:00:00+02:00',
  voided_by: null,
  voided_at: null,
  void_reason: null,
  created_at: '2026-12-01T09:00:00+02:00',
  updated_at: '2026-12-01T10:00:00+02:00',
  lines: [
    {
      id: 'l1',
      ...item('v1', 'راي بان RB5154', '2000000000015'),
      quantity: 3,
      returned_quantity: 0,
      location_here: null,
      unit_cost: '200.0000',
      line_total: '600.00',
    },
    {
      id: 'l2',
      ...item('v2', 'أوكلي OX8046', '2000000000022'),
      quantity: 2,
      returned_quantity: 0,
      location_here: null,
      unit_cost: '200.0000',
      line_total: '400.00',
    },
  ],
  ...over,
})

/** The same receipt without a cost right: the cost keys absent. */
export const costlessReceipt = (over: Partial<Receipt> = {}): Receipt => {
  const receipt = receiptOf(over)
  return { ...receipt, lines: receipt.lines.map(({ unit_cost: _c, line_total: _t, ...line }) => line) }
}

export const returnOf = (over: Partial<SupplierReturn> = {}): SupplierReturn => ({
  id: 'sr1',
  number: 'SR-MAA-2026-000001',
  supplier: { id: 's1', code: 'S-000001', name: 'النور للبصريات' },
  branch: { id: maadi.id, name: maadi.name, code: maadi.code },
  goods_receipt: { id: 'r1', number: 'GRN-MAA-2026-000001' },
  returned_on: '2026-12-05',
  reason: 'عيب',
  tax: null,
  total: '200.00',
  created_at: '2026-12-05T10:00:00+02:00',
  ...over,
})

export const showReceipt = (receipt: Receipt) =>
  server.use(http.get(url(`/api/receipts/${receipt.id}`), () => HttpResponse.json({ data: receipt })))

export const returnsAre = (...rows: SupplierReturn[]) =>
  server.use(http.get(url('/api/supplier-returns'), () => paged(rows)))

/** `GET /api/suppliers/{id}/prices` answers these (only those asked for). */
export const lastPricesAre = (...prices: LastPrice[]) => {
  const asked: string[] = []
  server.use(
    http.get(url('/api/suppliers/:id/prices'), ({ request }) => {
      const ids = (new URL(request.url).searchParams.get('variant_ids') ?? '').split(',')
      asked.push(...ids)
      return HttpResponse.json({ data: prices.filter((price) => ids.includes(price.variant_id)) })
    }),
  )
  return asked
}
