import { useTranslation } from 'react-i18next'

import { VariantLabel } from '@/components/VariantLabel'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'
import { isLens, variantName, type VariantLookup } from '@/lib/variants'

import { Barcode } from './Barcode'

/** A sheet of 65: 5 × 13 labels of 38.1 × 21.2 mm (the common L7651 die cut). */
const PER_PAGE = 65

export type LabelVariant = VariantLookup & { barcode: string }

type LabelProps = { variant: LabelVariant; shop: string; vat: boolean; className?: string }

/** One label, the same in both layouts but for the VAT note. */
function Label({ variant, shop, vat, className }: LabelProps) {
  const { t } = useTranslation()
  const { product } = variant
  const name = product.brand ? `${product.name} · ${product.brand.name}` : product.name
  const label = variantName(variant, product.kind, '')

  return (
    <article
      aria-label={label ? `${name} · ${label}` : name}
      className={cn('flex size-full flex-col overflow-hidden text-center leading-[1.15]', className)}
    >
      <p className="truncate text-[1.7mm]">
        <bdi>{shop}</bdi>
      </p>
      <p className="truncate text-[2.2mm] font-bold">
        <bdi>{name}</bdi>
      </p>
      {/* A long power takes a second line, and the price goes under it: every part of a power matters. */}
      <p className="flex flex-wrap items-baseline justify-center gap-x-[1.5mm] text-[2.1mm]">
        {label && (
          <VariantLabel
            variant={variant}
            kind={product.kind}
            className={cn('max-w-full', isLens(product.kind) && 'text-[1.7mm]')}
          />
        )}
        <span className="whitespace-nowrap">
          <span className="font-bold">
            <span dir="ltr">{formatMoney(variant.price)}</span> {t('labels.currency')}
          </span>
          {vat && <span className="ms-[1mm] text-[1.5mm]">{t('labels.vatIncluded')}</span>}
        </span>
      </p>
      {/* The bars take the height the words leave. */}
      <div className="relative my-[0.3mm] min-h-[5mm] flex-1">
        <Barcode code={variant.barcode} className="absolute inset-0 size-full" />
      </div>
      <p dir="ltr" className="font-mono text-[1.9mm] tracking-wide">
        {variant.barcode}
      </p>
    </article>
  )
}

type Props = { labels: LabelVariant[]; shop: string; a4: boolean }

/** The labels as they print: a page per thermal label, or A4 pages of 65 slots (the unused ones blank). */
export function LabelSheet({ labels, shop, a4 }: Props) {
  const { t } = useTranslation()

  if (!a4) {
    return (
      <ol className="flex flex-wrap justify-center gap-3 print:block">
        {labels.map((variant, i) => (
          <li
            key={i}
            className="paper h-[25mm] w-[38mm] break-after-page rounded-sm border p-[1.2mm] last:break-after-auto print:rounded-none print:border-0"
          >
            <Label variant={variant} shop={shop} vat={false} />
          </li>
        ))}
      </ol>
    )
  }

  return (
    <div className="flex flex-col gap-4 overflow-x-auto print:block print:overflow-visible">
      {Array.from({ length: Math.ceil(labels.length / PER_PAGE) }, (_, page) => (
        <ol
          key={page}
          aria-label={t('labels.page', { n: page + 1 })}
          className="paper mx-auto grid h-[297mm] w-[210mm] shrink-0 break-after-page auto-rows-[21.2mm] grid-cols-[repeat(5,38.1mm)] content-start gap-x-[2.5mm] overflow-hidden px-[4.75mm] pt-[10.7mm] last:break-after-auto"
        >
          {Array.from({ length: PER_PAGE }, (_, slot) => {
            const variant = labels[page * PER_PAGE + slot]
            return (
              <li key={slot} className="min-w-0 px-[1.5mm] py-[0.8mm]">
                {variant && <Label variant={variant} shop={shop} vat />}
              </li>
            )
          })}
        </ol>
      ))}
    </div>
  )
}
