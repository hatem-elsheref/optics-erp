import { http, HttpResponse } from 'msw'

import type { Destination, Transfer, TransferRow } from '@/features/stock/transferApi'

import { maadi, nasrCity } from './me'
import { server, url } from './server'

const branch = ({ id, name, code }: { id: string; name: string; code: string }) => ({ id, name, code })

/** Backend `TransferResource` without `costs.view`: المعادي → مدينة نصر, on the way, one line of 2. */
export const transferOf = (over: Partial<Transfer> = {}): Transfer => ({
  id: 't1',
  number: 'TR-MAA-2026-000001',
  status: 'sent',
  from_branch: branch(maadi),
  to_branch: branch(nasrCity),
  note: null,
  sent_by: { id: 'u1', name: 'منى' },
  sent_at: '2026-12-28T09:40:00+00:00',
  received_at: null,
  cancelled_at: null,
  received_by: null,
  cancelled_by: null,
  lines: [
    {
      id: 'l1',
      variant: { id: 'v1', sku: 'V-0000001', barcode: '2000000000015', label: 'Black C2 52□18-140' },
      product: { id: 'p1', code: 'P-2026-000001', name: 'راي بان RB5154', kind: 'frame' },
      quantity: 2,
    },
  ],
  created_at: '2026-12-28T09:40:00+00:00',
  ...over,
})

/** Backend `TransferListResource`. */
export const transferRowOf = (over: Partial<TransferRow> = {}): TransferRow => {
  const { lines: _lines, received_by: _r, cancelled_by: _c, value: _v, created_at: _a, ...header } = transferOf()
  return { ...header, lines_count: 1, quantity: 2, ...over }
}

export const warehouse: Destination = { id: 'b3', code: 'WH', name: 'المخزن الرئيسي', kind: 'warehouse' }

/** `GET /api/stock/transfer-destinations`: the other active branches. */
export const destinationsAre = (...branches: Destination[]) =>
  server.use(http.get(url('/api/stock/transfer-destinations'), () => HttpResponse.json({ data: branches })))

/** `GET /api/stock/transfers/t1` answers with this (and records the branch it was asked from). */
export const showTransfer = (transfer: Transfer) => {
  const from: (string | null)[] = []
  server.use(
    http.get(url(`/api/stock/transfers/${transfer.id}`), ({ request }) => {
      from.push(request.headers.get('X-Branch-Id'))
      return HttpResponse.json({ data: transfer })
    }),
  )
  return from
}
