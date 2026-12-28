import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { label } from '@/lib/audit'
import { formatMoney } from '@/lib/money'

import type { Product } from './api'

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="text-sm font-medium break-words">{children}</dd>
    </div>
  )
}

const ltr = (text: string) => <span dir="ltr">{text}</span>

/** The price with VAT, then the product's own facts and those of its kind; a fact not given is left out. */
export function ProductOverview({ product }: { product: Product }) {
  const { t, i18n } = useTranslation()
  const word = (group: string, value: string) => label(t, `catalog.${group}.${value}`, value)
  const per = product.kind === 'spectacle_lens' ? 'perPair' : product.kind === 'contact_lens' ? 'perBox' : null

  const facts: [string, ReactNode][] = [
    [t('catalog.vatRate'), ltr(`${product.vat_rate}%`)],
    [t('catalog.stockMode'), word('stockModes', product.stock_mode)],
    [t('catalog.unit'), ltr(product.unit)],
    [t('catalog.reorderPoint'), product.reorder_point],
    [t('catalog.material'), product.material && word('materials', product.material)],
    [t('catalog.rim'), product.rim && word('rims', product.rim)],
    [t('catalog.genderLabel'), product.gender && word('gender', product.gender)],
    [t('catalog.lensDesign'), product.lens_design && word('lensDesigns', product.lens_design)],
    [t('catalog.lensIndex'), product.lens_index && ltr(product.lens_index)],
    [t('catalog.coatings'), product.coatings?.map((coating) => word('coating', coating)).join(' · ')],
    [t('catalog.replacement'), product.replacement && word('replacements', product.replacement)],
    [t('catalog.packSize'), product.pack_size],
    [t('catalog.etaCode'), product.eta_item_code && ltr(product.eta_item_code)],
  ]

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section aria-label={t('catalog.price')} className="flex flex-col gap-1.5 rounded-2xl border bg-card p-5">
        <h2 className="text-sm font-medium text-muted-foreground">{t('catalog.price')}</h2>
        <p className="text-3xl font-extrabold tracking-tight tabular-nums">
          {formatMoney(product.price, i18n.language)}
        </p>
        <p className="text-xs text-muted-foreground">
          {t('catalog.inclVat')}
          {per && ` · ${t(`catalog.${per}`)}`}
        </p>
      </section>
      <section className="rounded-2xl border bg-card p-5 lg:col-span-2">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          {facts.map(
            ([term, value]) =>
              value !== null &&
              value !== undefined &&
              value !== '' && (
                <Fact key={term} term={term}>
                  {value}
                </Fact>
              ),
          )}
        </dl>
        {product.description && (
          <p className="mt-4 border-t pt-4 text-sm whitespace-pre-line">
            <bdi>{product.description}</bdi>
          </p>
        )}
      </section>
    </div>
  )
}
