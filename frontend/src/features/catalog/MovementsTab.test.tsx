import { screen, within } from '@testing-library/react'
import { http } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'

import { AppRoutes } from '@/AppRoutes'
import ar from '@/i18n/ar.json'
import en from '@/i18n/en.json'
import { movement, productOf, showProduct, stockMe, variantOf } from '@/test/catalog'
import { signedIn } from '@/test/me'
import { paged } from '@/test/paged'
import { renderApp } from '@/test/render'
import { server, url } from '@/test/server'

import { MOVEMENT_TYPES, type Movement } from './api'

const rows: [Movement['type'], Movement['source']['type'], string, string][] = [
  ['adjustment_out', 'stock_adjustment', 'ADJ-MAA-2026-000001', '/stock/adjustments/d1'],
  ['receipt', 'goods_receipt', 'GRN-MAA-2026-000002', '/purchases/d2'],
  ['supplier_return', 'supplier_return', 'SR-MAA-2026-000003', '/purchases/returns/d3'],
  ['transfer_out', 'stock_transfer', 'TR-MAA-2026-000004', '/stock/transfers/d4'],
]

describe('a variant’s movements', () => {
  beforeEach(() => {
    signedIn(stockMe())
    showProduct(productOf({ variants: [variantOf()] }))
  })

  it('names every movement type in Arabic and English', () => {
    for (const type of MOVEMENT_TYPES) {
      expect(ar.catalog.movements.types[type]).toBeTruthy()
      expect(en.catalog.movements.types[type]).toBeTruthy()
    }
    expect(Object.keys(ar.catalog.movements.types).sort()).toEqual([...MOVEMENT_TYPES].sort())
  })

  it('links the document of every kind by its number', async () => {
    server.use(
      http.get(url('/api/variants/v1/movements'), () =>
        paged(
          rows.map(([type, source, number], i) =>
            movement({ id: `m${i}`, type, source: { type: source, id: `d${i + 1}`, number, date: '2026-12-28' } }),
          ),
        ),
      ),
    )
    renderApp(<AppRoutes />, { route: '/products/p1?tab=movements' })
    const table = within(await screen.findByRole('table', { name: ar.catalog.tabs.movements }))

    for (const [type, , number, path] of rows) {
      expect(table.getByText(ar.catalog.movements.types[type])).toBeTruthy()
      expect(table.getByRole('link', { name: number }).getAttribute('href')).toBe(path)
    }
  })
})
