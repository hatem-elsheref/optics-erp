import { useTranslation } from 'react-i18next'

import { Combobox } from '@/components/ui/combobox'

import type { Product } from './api'
import { isolatedName } from './format'

type Props = { product: Product; value: string; onChange: (variantId: string) => void }

/** Which variant a stock tab is about, found by its label or SKU. */
export function VariantPicker({ product, value, onChange }: Props) {
  const { t } = useTranslation()
  return (
    <Combobox
      aria-label={t('catalog.variants.label')}
      prefix={t('catalog.variants.label')}
      placeholder={t('placeholders.variant')}
      value={value}
      options={product.variants.map((variant) => ({
        value: variant.id,
        label: `${isolatedName(variant, product.kind, t('catalog.variants.default'))} · ${variant.sku}`,
      }))}
      onChange={onChange}
      size="sm"
      className="w-full sm:w-80"
    />
  )
}
