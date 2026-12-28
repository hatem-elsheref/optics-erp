import { ArrowRightIcon, CloudOffIcon, PrinterIcon, TagsIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { Loader } from '@/components/Loader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { latinDigits } from '@/lib/barcode'
import { useDocumentTitle } from '@/lib/documentTitle'
import { keptSelection } from '@/lib/labels'
import { useAuth } from '@/lib/session'
import { useStoredFlag } from '@/lib/storedFlag'
import { productPath } from '@/lib/variants'

import { useLabelVariants } from './hooks'
import { LabelQuantities } from './LabelQuantities'
import { LabelSheet, type LabelVariant } from './LabelSheet'

/** Only while this page is open: the printed page is one label, or an A4 sheet; the margins are the layout's own. */
const PAGE_CSS = { thermal: '@page { size: 38mm 25mm; margin: 0; }', a4: '@page { size: A4; margin: 0; }' }

/** The digits typed for a quantity, as a number of labels (nothing is 0). */
const count = (text: string) => Number(text) || 0

const quantityText = (raw: string) => latinDigits(raw).replace(/\D/g, '').slice(0, 3)

/** What to print and how many of each (1 where not said): the address's `?variants=a,b&qty=1,2`, else the kept one. */
function chosen(params: URLSearchParams) {
  const named = params.get('variants')
  const kept = named === null ? keptSelection() : null
  const ids = kept?.ids ?? named!.split(',')
  const quantities = kept?.qty ?? (params.get('qty') ?? '').split(',')
  const asked = new Map<string, string>()
  for (const [i, id] of ids.entries()) {
    if (id && !asked.has(id)) asked.set(id, quantityText(String(quantities[i] ?? '')) || '1')
  }
  return asked
}

/**
 * `/labels`: barcode labels for the chosen variants, outside the app's shell. The bar, the layout choice (remembered in
 * this browser) and the quantities are not printed. Archived variants (their own or their product's) and ones without a
 * barcode are left out.
 */
export function LabelsPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const { me } = useAuth()
  const [a4, setA4] = useStoredFlag('optics.labels.a4')
  const asked = chosen(params)
  const query = useLabelVariants([...asked.keys()])
  const [edited, setEdited] = useState<Record<string, string>>({})
  useDocumentTitle(t('labels.title'), me.tenant.name)

  const all = query.data ?? []
  const active = all.filter((variant) => !variant.archived_at && !variant.product.archived_at)
  const printable = active.filter((variant): variant is LabelVariant => variant.barcode !== null)
  const value = (id: string) => edited[id] ?? asked.get(id) ?? '1'
  const labels = printable.flatMap((variant) => Array<LabelVariant>(count(value(variant.id))).fill(variant))
  const oneProduct = new Set(all.map((variant) => variant.product.id)).size === 1
  const back = oneProduct ? `${productPath(all[0]!.product)}?tab=variants` : '/products'

  return (
    <div className="min-h-dvh bg-background px-4 py-6 print:min-h-0 print:p-0">
      <style>{a4 ? PAGE_CSS.a4 : PAGE_CSS.thermal}</style>
      <div data-print="hide" className="mx-auto mb-6 flex max-w-2xl flex-col gap-4">
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="ps-2">
            <Link to={back}>
              <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
              {t('labels.back')}
            </Link>
          </Button>
          <Button
            className="ms-auto"
            aria-disabled={labels.length === 0 || undefined}
            onClick={() => labels.length > 0 && window.print()}
          >
            <PrinterIcon aria-hidden />
            {t('labels.print')}
          </Button>
        </div>
        <h1 className="text-xl font-bold">{t('labels.title')}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label={t('labels.layout')}
            value={a4 ? 'a4' : 'thermal'}
            onChange={(next) => setA4(next === 'a4')}
            options={[
              { value: 'thermal', label: t('labels.thermal') },
              { value: 'a4', label: t('labels.a4') },
            ]}
          />
          <output className="ms-auto text-sm text-muted-foreground">{t('labels.total', { n: labels.length })}</output>
        </div>
        {active.length < all.length && (
          <p className="text-sm text-muted-foreground">
            {t('labels.archivedLeftOut', { n: all.length - active.length })}
          </p>
        )}
        {printable.length < active.length && (
          <p className="text-sm text-warning">
            {t('labels.noBarcodeLeftOut', { n: active.length - printable.length })}
          </p>
        )}
        {printable.length > 0 && (
          <LabelQuantities
            variants={printable}
            value={value}
            onChange={(id, text) => setEdited((current) => ({ ...current, [id]: quantityText(text) }))}
          />
        )}
      </div>
      {query.isError && !query.data ? (
        <EmptyState tone="danger" icon={CloudOffIcon} title={errorMessage(query.error)} />
      ) : query.isLoading ? (
        <Loader />
      ) : printable.length === 0 ? (
        <EmptyState icon={TagsIcon} title={t('labels.empty')} description={t('labels.emptyHint')} />
      ) : (
        <LabelSheet labels={labels} shop={me.tenant.name} a4={a4} />
      )}
    </div>
  )
}
