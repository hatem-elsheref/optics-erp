import { http, HttpResponse } from 'msw'

import type { Brand, BranchHolding, Movement, Product, ProductRow, Variant } from '@/features/catalog/api'

import { maadi, makeMe } from './me'
import { server, url } from './server'

/** Someone who may see products (by default nothing else: no costs, no writes). */
export const stockMe = (permissions = ['products.view']) => makeMe({ permissions })

/** A list row (backend `ProductListResource`). */
export const productRow = (over: Partial<ProductRow> = {}): ProductRow => ({
  id: 'p1',
  code: 'P-2026-000001',
  kind: 'frame',
  name: 'راي بان RB5154',
  brand: { id: 'br1', name: 'Ray-Ban' },
  price: '1250.00',
  stock_mode: 'stocked',
  variants_count: 2,
  quantity_here: 3,
  stock_status: 'in',
  archived_at: null,
  ...over,
})

export const variantOf = (over: Partial<Variant> = {}): Variant => ({
  id: 'v1',
  sku: 'V-0000001',
  barcode: '2000000000015',
  barcode_source: 'generated',
  label: 'Black C2 52□18-140',
  price: '1250.00',
  price_override: null,
  reorder_point: null,
  archived_at: null,
  quantity_here: 5,
  stock_status: 'in',
  ...over,
})

/** A product's page (backend `ProductResource`). */
export const productOf = (over: Partial<Product> = {}): Product => ({
  id: 'p1',
  code: 'P-2026-000001',
  kind: 'frame',
  name: 'راي بان RB5154',
  description: null,
  brand: { id: 'br1', name: 'Ray-Ban' },
  stock_mode: 'stocked',
  price: '1250.00',
  vat_rate: '14.00',
  eta_item_code: null,
  unit: 'EA',
  reorder_point: 2,
  material: 'acetate',
  rim: 'full',
  gender: 'unisex',
  lens_design: null,
  lens_index: null,
  coatings: null,
  replacement: null,
  pack_size: null,
  variants: [variantOf()],
  archived_at: null,
  ...over,
})

/** A branch's holding as sent with `costs.view`; leave the cost keys out for someone without it. */
export const holding = (over: Partial<BranchHolding> = {}): BranchHolding => ({
  branch: { id: maadi.id, name: maadi.name, code: maadi.code },
  quantity: 2,
  reorder_point: 2,
  location: null,
  status: 'low',
  ...over,
})

export const movement = (over: Partial<Movement> = {}): Movement => ({
  id: 'm1',
  type: 'adjustment_out',
  quantity: -1,
  quantity_after: 2,
  occurred_at: '2026-12-28T09:00:00+02:00',
  user: { id: 'u1', name: 'منى' },
  source: { type: 'stock_adjustment', id: 'a1', number: 'ADJ-MAA-2026-000001', date: '2026-12-28' },
  note: null,
  ...over,
})

export const brandsFixture: Brand[] = [
  { id: 'br2', name: 'Acuvue', kinds: ['contact_lens', 'solution'] },
  { id: 'br1', name: 'Ray-Ban', kinds: ['frame', 'sunglasses'] },
]

/** `GET /api/brands` answers these brands, only those for `?kind=` when it is asked. */
export const listBrandsAnswer = (brands: Brand[] = brandsFixture) =>
  server.use(
    http.get(url('/api/brands'), ({ request }) => {
      const kind = new URL(request.url).searchParams.get('kind')
      return HttpResponse.json({ data: brands.filter((brand) => !kind || brand.kinds.some((k) => k === kind)) })
    }),
  )

/** `GET /api/products/:id` answers this product. */
export const showProduct = (product: Product) =>
  server.use(http.get(url(`/api/products/${product.id}`), () => HttpResponse.json({ data: product })))
