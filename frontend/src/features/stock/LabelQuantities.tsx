import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { VariantLabel } from '@/components/VariantLabel'
import { variantName } from '@/lib/variants'

import type { LabelVariant } from './LabelSheet'

type Props = { variants: LabelVariant[]; value: (id: string) => string; onChange: (id: string, text: string) => void }

/** How many labels of each, before printing. Not printed itself. */
export function LabelQuantities({ variants, value, onChange }: Props) {
  const { t } = useTranslation()

  return (
    <ul aria-label={t('labels.quantity')} className="divide-y rounded-2xl border bg-card">
      {variants.map((variant) => {
        const label = variantName(variant, variant.product.kind, '')
        const name = label ? `${variant.product.name} · ${label}` : variant.product.name
        return (
          <li key={variant.id} className="flex items-center gap-3 px-4 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                <bdi>{variant.product.name}</bdi>
              </p>
              {label && (
                <p className="truncate text-xs text-muted-foreground">
                  <VariantLabel variant={variant} kind={variant.product.kind} />
                </p>
              )}
            </div>
            <Input
              dir="ltr"
              inputMode="numeric"
              maxLength={3}
              className="w-20 shrink-0 text-center"
              aria-label={t('labels.quantityOf', { name })}
              placeholder={t('labels.quantityExample')}
              value={value(variant.id)}
              onChange={(event) => onChange(variant.id, event.target.value)}
              onFocus={(event) => event.target.select()}
            />
          </li>
        )
      })}
    </ul>
  )
}
