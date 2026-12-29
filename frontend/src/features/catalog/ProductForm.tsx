import { FormProvider, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { usePageTitle } from '@/components/layout/pageTitle'
import { screens } from '@/components/layout/screens'
import { LeaveGuard } from '@/components/LeaveGuard'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'

import type { Product } from './api'
import { BasicsFields } from './BasicsFields'
import { FormCard } from './FormCard'
import { productPath } from './format'
import { GridSection } from './GridSection'
import { KindFields } from './KindFields'
import { KindPicker } from './KindPicker'
import { hasSizeLabel, isFrame, isLensKind, type ProductFormValues } from './schema'
import { useProductForm } from './useProductForm'
import { VariantsEditor } from './VariantsEditor'

/** The new variants of a frame (rows) or a stocked lens (power grid); nothing for the rest. */
function Variants({ product }: { product: Product | null }) {
  const { t } = useTranslation()
  const [kind, stockMode] = useWatch({ name: ['kind', 'stock_mode'] }) as [string, string]
  const frame = isFrame(kind)
  if (!frame && !(isLensKind(kind) && (kind !== 'spectacle_lens' || stockMode === 'stocked'))) return null

  const existing = product?.variants.length ?? 0
  return (
    <FormCard title={t('catalog.form.variantsTitle')} hint={t('catalog.form.variantsHint')}>
      {existing > 0 && (
        <p className="text-sm text-muted-foreground">
          {t('catalog.form.existing', { n: existing })}{' '}
          <Link
            to={`${productPath(product!)}?tab=variants`}
            className="font-medium text-primary transition-colors hover:text-primary/80"
          >
            {t('catalog.form.editExisting')}
          </Link>
        </p>
      )}
      {product?.archived_at ? (
        <p className="text-sm text-muted-foreground">{t('errors.product_archived')}</p>
      ) : frame ? (
        <VariantsEditor />
      ) : (
        <GridSection />
      )}
    </FormCard>
  )
}

/** The size written on a bottle or a box: kept on the product's one variant. */
function SizeLabel({ product }: { product: Product | null }) {
  const { t } = useTranslation()
  const kind = useWatch({ name: 'kind' }) as string
  const form = useFormContext<ProductFormValues>()
  if (!hasSizeLabel(kind) || (product?.variants.length ?? 1) > 1) return null
  return (
    <Field label={t('catalog.form.sizeLabel')} className="sm:max-w-xs">
      {(control) => (
        <Input {...control} {...form.register('size_label')} maxLength={80} placeholder={t('placeholders.sizeLabel')} />
      )}
    </Field>
  )
}

/**
 * A product on one page: what it is (kind first), its facts, then its new variants. Sticky footer; leaving with
 * something typed asks first.
 */
export function ProductForm({ product, barcode }: { product: Product | null; barcode?: string }) {
  const { t } = useTranslation()
  const { form, submit, busy, savedId, saved } = useProductForm(product, barcode)
  const kind = useWatch({ control: form.control, name: 'kind' })
  const locked = (product?.variants.length ?? 0) > 0
  usePageTitle(
    t(product ? 'catalog.form.titleEdit' : 'catalog.form.titleNew'),
    product ? [{ label: product.name, to: productPath(product) }] : [],
  )

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <PageHeader
          title={t(product ? 'catalog.form.titleEdit' : 'catalog.form.titleNew')}
          description={product ? <bdi>{product.name}</bdi> : t('catalog.form.newHint')}
        />
        <FormCard title={t('catalog.kind')}>
          <KindPicker locked={locked} />
        </FormCard>
        {kind !== '' && (
          <>
            <FormCard title={t('catalog.form.basics')}>
              <BasicsFields brand={product?.brand ?? null} />
            </FormCard>
            <FormCard title={t('catalog.form.details')}>
              <KindFields locked={locked} />
              <SizeLabel product={product} />
            </FormCard>
            <Variants product={product} />
          </>
        )}
        <footer className="sticky bottom-(--tabbar-h) z-10 -mx-4 flex items-center justify-end gap-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <Button asChild variant="ghost" className="me-auto">
            <Link to={savedId ? productPath({ id: savedId }) : screens.products.path}>{t('common.cancel')}</Link>
          </Button>
          <Button type="submit" loading={busy} aria-disabled={busy || undefined}>
            {t('catalog.form.save')}
          </Button>
        </footer>
      </form>
      <LeaveGuard when={form.formState.isDirty} saved={saved} />
    </FormProvider>
  )
}
