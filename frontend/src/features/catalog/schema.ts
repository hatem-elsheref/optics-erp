/**
 * The product form and the client's copy of the server's rules (`ValidatesProductInput`, `AddVariantsRequest`). The
 * server stays the authority. Every value is text as typed; `toProductBody` and `toNewVariants` make the requests.
 */
import type { TFunction } from 'i18next'
import { z } from 'zod'

import { normaliseScan } from '@/lib/barcode'
import { asAscii } from '@/lib/optical'

import type { NewVariant, Product, ProductBody, ProductKind } from './api'
import type { GridSpec } from './powerGrid'

export const MATERIALS = ['acetate', 'tr90', 'titanium', 'metal', 'plastic', 'other'] as const
export const RIMS = ['full', 'half', 'rimless'] as const
export const GENDERS = ['men', 'women', 'unisex', 'kids'] as const
export const DESIGNS = ['single_vision', 'bifocal', 'progressive', 'office'] as const
export const INDEXES = ['1.50', '1.53', '1.56', '1.59', '1.60', '1.67', '1.74'] as const
export const COATINGS = ['ar', 'blue_cut', 'photochromic', 'polarized', 'hard_coat', 'uv', 'tint'] as const
export const REPLACEMENTS = ['daily', 'biweekly', 'monthly', 'quarterly', 'yearly'] as const

export const isFrame = (kind: string) => kind === 'frame' || kind === 'sunglasses'
export const isLensKind = (kind: string) => kind === 'spectacle_lens' || kind === 'contact_lens'
export const hasSizeLabel = (kind: string) => kind === 'solution' || kind === 'accessory'

export const ROW_FIELDS = ['color_name', 'color_code', 'eye_size', 'bridge', 'temple', 'barcode', 'price'] as const
export type RowField = (typeof ROW_FIELDS)[number]
/** `row` holds nothing: a server error about the whole variant (`variants.<i>`) is put there. */
export type VariantRow = Record<RowField | 'row', string>

export const emptyRow = (over: Partial<VariantRow> = {}): VariantRow => ({
  row: '',
  color_name: '',
  color_code: '',
  eye_size: '',
  bridge: '',
  temple: '',
  barcode: '',
  price: '',
  ...over,
})

export const isBlankRow = (row: VariantRow) => ROW_FIELDS.every((name) => row[name].trim() === '')

/** The sizes of the last colour, without the colour: what a new colour comes in. */
export function newColourRows(rows: VariantRow[]): VariantRow[] {
  const last = rows.at(-1)
  if (!last) return [emptyRow()]
  return rows
    .filter((row) => row.color_name === last.color_name && row.color_code === last.color_code)
    .map(({ eye_size, bridge, temple }) => emptyRow({ eye_size, bridge, temple }))
}

export type ProductFormValues = {
  kind: ProductKind | ''
  brand_id: string
  name: string
  description: string
  stock_mode: 'stocked' | 'ordered'
  price: string
  vat_rate: string
  eta_item_code: string
  reorder_point: string
  material: string
  rim: string
  gender: string
  lens_design: string
  lens_index: string
  coatings: string[]
  replacement: string
  pack_size: string
  /** A solution's or accessory's size, kept on its one variant. */
  size_label: string
  variants: VariantRow[]
  grid: GridSpec | null
}

/** `barcode`: a new product's first variant row starts with it (a code scanned on a receipt that no item had). */
export function valuesFor(product: Product | null, barcode = ''): ProductFormValues {
  const only = product && hasSizeLabel(product.kind) && product.variants.length === 1 ? product.variants[0] : null
  return {
    kind: product?.kind ?? '',
    brand_id: product?.brand?.id ?? '',
    name: product?.name ?? '',
    description: product?.description ?? '',
    stock_mode: product?.stock_mode ?? 'stocked',
    price: product?.price ?? '',
    vat_rate: product?.vat_rate ?? '14',
    eta_item_code: product?.eta_item_code ?? '',
    reorder_point: String(product?.reorder_point ?? ''),
    material: product?.material ?? '',
    rim: product?.rim ?? '',
    gender: product?.gender ?? '',
    lens_design: product?.lens_design ?? '',
    lens_index: product?.lens_index ?? '',
    coatings: product?.coatings ?? [],
    replacement: product?.replacement ?? '',
    pack_size: String(product?.pack_size ?? ''),
    size_label: only?.label ?? '',
    // A new frame starts with one empty row; an existing product only takes new ones.
    variants: product ? [] : [emptyRow({ barcode })],
    grid: null,
  }
}

const MONEY = /^\d{1,12}(\.\d{1,2})?$/
const number = (text: string) => asAscii(text)
const wholeIn = (text: string, min: number, max: number) =>
  /^\d+$/.test(number(text)) && Number(number(text)) >= min && Number(number(text)) <= max

export function productSchema(t: TFunction) {
  const required = t('errors.required')
  const invalid = t('errors.invalid')

  return z.custom<ProductFormValues>().superRefine((values, ctx) => {
    const refuse = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })
    const money = (path: (string | number)[], text: string) => {
      if (!MONEY.test(number(text))) refuse(path, invalid)
    }
    const whole = (path: (string | number)[], text: string, min: number, max: number) => {
      if (text.trim() !== '' && !wholeIn(text, min, max)) refuse(path, t('errors.between', { min, max }))
    }

    if (values.kind === '') refuse(['kind'], required)
    if (values.name.trim() === '') refuse(['name'], required)
    if (values.price.trim() === '') refuse(['price'], required)
    else money(['price'], values.price)
    money(['vat_rate'], values.vat_rate)
    if (Number(number(values.vat_rate)) > 100) refuse(['vat_rate'], t('errors.between', { min: 0, max: 100 }))
    whole(['reorder_point'], values.reorder_point, 0, 1_000_000)
    if (values.kind === 'contact_lens') whole(['pack_size'], values.pack_size, 1, 1000)

    if (!isFrame(values.kind)) return
    values.variants.forEach((row, i) => {
      if (isBlankRow(row)) return
      const at = (name: keyof VariantRow) => ['variants', i, name]
      if (!row.color_name.trim() && !row.color_code.trim() && !row.eye_size.trim()) {
        refuse(at('row'), t('catalog.form.rowNeeds'))
      }
      for (const name of ['eye_size', 'bridge', 'temple'] as const) whole(at(name), row[name], 1, 999)
      if (row.barcode.trim() !== '' && normaliseScan(row.barcode) === null) refuse(at('barcode'), invalid)
      if (row.price.trim() !== '') money(at('price'), row.price)
    })
  })
}

const text = (value: string) => value.trim() || null
const int = (value: string) => (value.trim() === '' ? null : Number(number(value)))

/** The product's own fields. Only the fields of its kind go: the server refuses the others. */
export function toProductBody(values: ProductFormValues): ProductBody {
  const kind = values.kind as ProductKind
  const body: ProductBody = {
    kind,
    brand_id: values.brand_id || null,
    name: values.name.trim(),
    description: text(values.description),
    stock_mode: kind === 'spectacle_lens' ? values.stock_mode : 'stocked',
    price: number(values.price),
    vat_rate: number(values.vat_rate),
    eta_item_code: text(values.eta_item_code),
    reorder_point: int(values.reorder_point),
  }
  if (isFrame(kind)) {
    Object.assign(body, { material: text(values.material), rim: text(values.rim), gender: text(values.gender) })
  } else if (kind === 'spectacle_lens') {
    Object.assign(body, {
      lens_design: text(values.lens_design),
      lens_index: text(values.lens_index),
      coatings: values.coatings.length > 0 ? values.coatings : null,
    })
  } else if (kind === 'contact_lens') {
    Object.assign(body, { replacement: text(values.replacement), pack_size: int(values.pack_size) })
  }
  return body
}

/** The rows to add, blank ones left out, and for each sent one its row on screen (to put errors back). */
export function toNewVariants(rows: VariantRow[]): { variants: NewVariant[]; rows: number[] } {
  const sent: { variant: NewVariant; row: number }[] = []
  rows.forEach((row, i) => {
    if (isBlankRow(row)) return
    const variant: NewVariant = {}
    for (const name of ROW_FIELDS) {
      const value = row[name].trim()
      if (value === '') continue
      if (name === 'barcode') variant.barcode = normaliseScan(value) ?? value
      else variant[name] = name === 'color_name' || name === 'color_code' ? value : number(value)
    }
    sent.push({ variant, row: i })
  })
  return { variants: sent.map((item) => item.variant), rows: sent.map((item) => item.row) }
}
