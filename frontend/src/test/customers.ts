import { http, HttpResponse } from 'msw'

import type { Customer, CustomerRow, LookupMatch } from '@/features/customers/api'

import { paged } from './paged'
import { makeMe, maadi } from './me'
import { server, url } from './server'

/** Someone who may see and add customers (and nothing else of the admin screens). */
export const counterMe = (permissions = ['customers.view', 'customers.manage']) => makeMe({ permissions })

/** A list row (backend `CustomerListResource`). */
export const customerRow = (over: Partial<CustomerRow> = {}): CustomerRow => ({
  id: 'c1',
  code: 'C-2026-000001',
  name: 'أحمد محمود',
  mobile: '+201012345678',
  mobile_verified: true,
  family: null,
  last_exam_on: null,
  next_exam_due_on: null,
  created_branch: { id: maadi.id, name: maadi.name },
  archived_at: null,
  ...over,
})

/** A customer's page (backend `CustomerResource`). */
export const customerOf = (over: Partial<Customer> = {}): Customer => ({
  ...customerRow(),
  mobile_alt: null,
  contact_phone: '+201012345678',
  gender: null,
  birth_date: null,
  birth_date_estimated: false,
  age: null,
  notes: null,
  whatsapp_opt_in: false,
  whatsapp_opt_in_at: null,
  relationship: null,
  family: null,
  latest_prescription: null,
  created_at: '2026-12-28T09:00:00+02:00',
  updated_at: '2026-12-28T09:00:00+02:00',
  ...over,
})

export const lookupMatch = (over: Partial<LookupMatch> = {}): LookupMatch => ({
  id: 'c9',
  code: 'C-2026-000009',
  name: 'سارة علي',
  family_id: null,
  archived_at: null,
  ...over,
})

/** `GET /api/customers` answers these rows, whatever is asked. */
export const listCustomers = (...rows: CustomerRow[]) => server.use(http.get(url('/api/customers'), () => paged(rows)))

/** `GET /api/customers/lookup` answers these matches. */
export const lookupAnswers = (...matches: LookupMatch[]) =>
  server.use(http.get(url('/api/customers/lookup'), () => HttpResponse.json({ data: matches })))

/** `GET /api/customers/:id` answers this customer. */
export const showCustomer = (customer: Customer) =>
  server.use(http.get(url(`/api/customers/${customer.id}`), () => HttpResponse.json({ data: customer })))

export const refuse = (field: string, code: string, status = 422) =>
  HttpResponse.json({ message: 'no', errors: { [field]: [{ code, params: {} }] } }, { status })
