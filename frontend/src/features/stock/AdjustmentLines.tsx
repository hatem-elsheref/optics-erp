import { Trash2Icon } from 'lucide-react'
import { useId } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { ShelfTag } from '@/components/ShelfTag'
import { Button } from '@/components/ui/button'
import { VariantLabel } from '@/components/VariantLabel'
import { Input } from '@/components/ui/input'
import { formatMoney } from '@/lib/money'
import { variantName } from '@/lib/variants'

import type { Reason } from './api'
import { asksCost, bringsIn, isSigned, lineValue, type AdjustmentValues } from './schema'

type Props = { index: number; reason: Reason; seesCosts: boolean; onRemove: () => void }

/** One variant of the adjustment: how many and, for what comes in, what a unit cost. */
export function AdjustmentLineRow({ index, reason, seesCosts, onRemove }: Props) {
  const { t, i18n } = useTranslation()
  const title = useId()
  const form = useFormContext<AdjustmentValues>()
  const line = useWatch({ control: form.control, name: `lines.${index}` })
  const errors = form.formState.errors.lines?.[index]
  if (!line) return null

  const named = `${line.name} ${variantName(line, line.kind, '')}`.trim()
  const costed = asksCost(reason, line.quantity, seesCosts)
  const value = lineValue(reason, line, seesCosts)
  const messages = [errors?.variant_id?.message, errors?.quantity?.message, errors?.unit_cost?.message].filter(Boolean)

  return (
    <li aria-labelledby={title} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-end gap-3">
        <div id={title} className="min-w-0 flex-1 basis-48 self-center leading-tight">
          <bdi className="block font-medium">{line.name}</bdi>
          <span className="block text-xs text-muted-foreground">
            <VariantLabel variant={line} kind={line.kind} /> ·{' '}
            <span dir="ltr" className="tabular-nums">
              {line.sku}
            </span>
          </span>
          <ShelfTag location={line.location} />
        </div>
        <label className="flex w-24 flex-col gap-1 text-xs text-muted-foreground">
          <span aria-hidden>{t('catalog.quantity')}</span>
          <Input
            {...form.register(`lines.${index}.quantity`)}
            aria-label={t('adjustment.quantityOf', { name: named })}
            aria-invalid={Boolean(errors?.quantity)}
            dir="ltr"
            // A phone's number pad has no minus sign.
            inputMode={isSigned(reason) ? 'text' : 'numeric'}
            autoComplete="off"
            placeholder="1"
            className="tabular-nums"
          />
        </label>
        {costed && (
          <label className="flex w-32 flex-col gap-1 text-xs text-muted-foreground">
            <span aria-hidden>{t('catalog.unitCost')}</span>
            <Input
              {...form.register(`lines.${index}.unit_cost`)}
              aria-label={t('adjustment.costOf', { name: named })}
              aria-invalid={Boolean(errors?.unit_cost)}
              dir="ltr"
              inputMode="decimal"
              autoComplete="off"
              placeholder={bringsIn(reason) ? t('placeholders.unitCost') : t('adjustment.averageCost')}
              className="tabular-nums"
            />
          </label>
        )}
        {value !== null && (
          <span className="flex h-(--control-h) min-w-20 items-center justify-end text-sm tabular-nums">
            {formatMoney(value, i18n.language)}
          </span>
        )}
        <Button
          type="button"
          variant="destructive-ghost"
          size="icon"
          aria-label={t('adjustment.remove', { name: named })}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
      {messages.length > 0 && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {messages.join(' ')}
        </p>
      )}
    </li>
  )
}
