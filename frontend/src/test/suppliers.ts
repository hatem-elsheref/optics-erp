import { http, HttpResponse } from 'msw'

import type { Payment, StatementLine } from '@/features/suppliers/api'
import type { ReceiptRow, Supplier } from '@/lib/suppliers'

import { maadi, makeMe } from './me'
import { meta, paged } from './paged'
import { server, url } from './server'

/** Someone who may see, keep and pay suppliers (and nothing else of the admin screens). */
export const buyerMe = (
  permissions = ['suppliers.view', 'suppliers.manage', 'supplier_payments.create', 'purchases.manage'],
) => makeMe({ permissions })

/** Backend `SupplierResource`. */
export const supplierOf = (over: Partial<Supplier> = {}): Supplier => ({
  id: 's1',
  code: 'S-000001',
  name: 'النور للبصريات',
  mobile: '+201012345678',
  mobile_verified: true,
  phone_alt: null,
  address: 'عابدين',
  tax_id: '123-456-789',
  notes: null,
  balance: '1250.00',
  opening_balance_set: false,
  archived_at: null,
  last_activity_on: '2026-12-20',
  ...over,
})

/** Backend `ReceiptListResource`, posted and unpaid. */
export const receiptRow = (over: Partial<ReceiptRow> = {}): ReceiptRow => ({
  id: 'r1',
  number: 'GRN-MAA-2026-000001',
  status: 'posted',
  payment_status: 'unpaid',
  supplier: { id: 's1', code: 'S-000001', name: 'النور للبصريات' },
  branch: { id: maadi.id, name: maadi.name, code: maadi.code },
  supplier_invoice_no: null,
  received_on: '2026-12-01',
  total: '1000.00',
  paid: '0.00',
  returned: '0.00',
  left: '1000.00',
  lines_count: 2,
  posted_at: '2026-12-01T10:00:00+02:00',
  created_at: '2026-12-01T09:00:00+02:00',
  ...over,
})

export const statementLine = (over: Partial<StatementLine> = {}): StatementLine => ({
  id: 'l1',
  date: '2026-12-01',
  type: 'receipt',
  number: 'GRN-MAA-2026-000001',
  source: { type: 'goods_receipt', id: 'r1' },
  branch: { id: maadi.id, name: maadi.name, code: maadi.code },
  debit: null,
  credit: '1000.00',
  balance: '1250.00',
  ...over,
})

export const paymentOf = (over: Partial<Payment> = {}): Payment => ({
  id: 'p1',
  number: 'SP-MAA-2026-000001',
  status: 'posted',
  supplier: { id: 's1', code: 'S-000001', name: 'النور للبصريات' },
  branch: { id: maadi.id, name: maadi.name, code: maadi.code },
  amount: '500.00',
  allocated: '500.00',
  method: 'cash',
  reference: null,
  cheque_no: null,
  cheque_due_on: null,
  paid_on: '2026-12-10',
  note: null,
  voided_at: null,
  void_reason: null,
  created_at: '2026-12-10T10:00:00+02:00',
  ...over,
})

export const listSuppliers = (...rows: Supplier[]) => server.use(http.get(url('/api/suppliers'), () => paged(rows)))

export const showSupplier = (supplier: Supplier = supplierOf()) =>
  server.use(http.get(url(`/api/suppliers/${supplier.id}`), () => HttpResponse.json({ data: supplier })))

/** The receipts with something left; `left` all of them. */
export const outstandingAre = (rows: ReceiptRow[], left = '1000.00') =>
  server.use(
    http.get(url('/api/suppliers/:id/outstanding'), () =>
      HttpResponse.json({ data: rows, meta: { ...meta({ total: rows.length }), left } }),
    ),
  )

export const statementIs = (rows: StatementLine[], opening = '250.00', closing = '1250.00') =>
  server.use(
    http.get(url('/api/suppliers/:id/statement'), () =>
      HttpResponse.json({
        data: rows,
        meta: { ...meta({ total: rows.length }), opening_balance: opening, closing_balance: closing },
      }),
    ),
  )
