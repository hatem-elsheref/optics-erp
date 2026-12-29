import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'
import { variantName, type ProductKind } from '@/lib/variants'

type Props = { variant: { label: string | null }; kind: ProductKind; className?: string }

/**
 * A variant's label, always left to right: in an Arabic page the powers and sizes are otherwise reordered. A variant
 * without one is the translated default, in the page's direction. Inline: put it in a block to keep it on its side.
 * Never wraps: a power such as "−2.00 / −0.50 × 180" reads as one value.
 */
export function VariantLabel({ variant, kind, className }: Props) {
  const { t } = useTranslation()
  if (!variant.label) return <bdi className={className}>{t('catalog.variants.default')}</bdi>
  return (
    <bdi dir="ltr" className={cn('whitespace-nowrap tabular-nums', className)}>
      {variantName(variant, kind, '')}
    </bdi>
  )
}
