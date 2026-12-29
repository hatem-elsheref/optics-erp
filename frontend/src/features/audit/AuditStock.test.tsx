import { screen, within } from '@testing-library/react'
import { http } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import en from '@/i18n/en.json'
import { maadi, makeMe, nasrCity, signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

import type { AuditEvent } from './api'
import { EVENTS } from './events'

const event = (over: Partial<AuditEvent>): AuditEvent => ({
  id: 'e1',
  occurred_at: '2026-12-26T10:30:00+00:00',
  actor_name: 'حاتم',
  branch_id: maadi.id,
  event: 'stock.transfer_sent',
  subject_label: 'TR-MAA-2026-000001',
  subject_type: 'stock_transfer',
  subject_id: 't1',
  data: { number: 'TR-MAA-2026-000001', to_branch_id: nasrCity.id, lines: 2, quantity: 5 },
  reason: null,
  ...over,
})

const at = (path: string, words: Record<string, unknown>) =>
  path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], words)

const trail = (events: AuditEvent[]) =>
  server.use(
    http.get(url('/api/audit-events'), () => paged(events)),
    http.get(url('/api/branches'), () =>
      paged([maadi, nasrCity].map((branch) => ({ ...branch, phone: null, address: null, is_active: true }))),
    ),
    http.get(url('/api/users'), () => paged([])),
  )

const row = async (name: string) => (await screen.findByRole('cell', { name })).closest('tr')!

describe('stock and purchase events in the trail', () => {
  beforeEach(() => signedIn(makeMe({ permissions: ['audit.view', 'products.view', 'suppliers.view'] })))

  it('has Arabic and English words for every event it offers', () => {
    for (const name of EVENTS) {
      expect(at(`audit.events.${name}`, ar), `ar ${name}`).toBeTypeOf('string')
      expect(at(`audit.events.${name}`, en), `en ${name}`).toBeTypeOf('string')
    }
    expect(EVENTS).toEqual(
      expect.arrayContaining(['stock.transfer_sent', 'stock.transfer_received', 'stock.transfer_cancelled']),
    )
  })

  it('labels the transfer fields in both languages', () => {
    for (const field of ['to_branch_id', 'from_branch_id', 'quantity', 'variant', 'before', 'after']) {
      expect(at(`audit.fields.${field}`, ar), `ar ${field}`).toBeTypeOf('string')
      expect(at(`audit.fields.${field}`, en), `en ${field}`).toBeTypeOf('string')
    }
  })

  it('names a transfer, links it, and shows the other branch by name', async () => {
    trail([event({})])
    const { user } = renderApp(<AppRoutes />, { route: '/audit' })

    const found = await row('حاتم')
    expect(within(found).getByText(ar.audit.events.stock.transfer_sent)).toBeTruthy()
    expect(within(found).getByRole('link', { name: 'TR-MAA-2026-000001' }).getAttribute('href')).toBe(
      '/stock/transfers/t1',
    )
    await user.click(within(found).getByRole('button', { name: ar.audit.details }))

    expect(screen.getByRole('rowheader', { name: ar.audit.fields.to_branch_id })).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: ar.audit.fields.to_branch_id }).closest('tr')!.textContent).toContain(
      nasrCity.name,
    )
  })

  it('links receipts, returns and payments to their pages', async () => {
    trail([
      event({
        id: 'e1',
        event: 'receipt.posted',
        subject_type: 'goods_receipt',
        subject_id: 'r1',
        subject_label: 'GRN-1',
      }),
      event({
        id: 'e2',
        event: 'supplier_return.created',
        subject_type: 'supplier_return',
        subject_id: 's1',
        subject_label: 'SR-1',
      }),
      event({
        id: 'e3',
        event: 'supplier_payment.created',
        subject_type: 'supplier_payment',
        subject_id: 'p1',
        subject_label: 'SP-1',
        data: { number: 'SP-1', supplier_id: 'sup1' },
      }),
    ])
    renderApp(<AppRoutes />, { route: '/audit' })

    expect((await screen.findByRole('link', { name: 'GRN-1' })).getAttribute('href')).toBe('/purchases/r1')
    expect(screen.getByRole('link', { name: 'SR-1' }).getAttribute('href')).toBe('/purchases/returns/s1')
    expect(screen.getByRole('link', { name: 'SP-1' }).getAttribute('href')).toBe('/suppliers/sup1?tab=payments')
  })

  it('does not link a purchase document for someone who cannot see suppliers', async () => {
    signedIn(makeMe({ permissions: ['audit.view', 'products.view'] }))
    trail([event({ event: 'receipt.posted', subject_type: 'goods_receipt', subject_id: 'r1', subject_label: 'GRN-1' })])
    renderApp(<AppRoutes />, { route: '/audit' })

    expect((await screen.findAllByText('GRN-1')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: 'GRN-1' })).toBeNull()
  })
})
