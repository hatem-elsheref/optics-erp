import { Trash2Icon } from 'lucide-react'
import { useId } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { ShelfTag } from '@/components/ShelfTag'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { VariantLabel } from '@/components/VariantLabel'
import { variantName } from '@/lib/variants'

import type { ReturnValues } from './returnSchema'

type Props = { index: number; linked: boolean; costs: boolean; onRemove: () => void }

/** One item going back: how many (linked: at most what the receipt brought), and blank, an optional unit cost. */
export function ReturnLineRow({ index, linked, costs, onRemove }: Props) {
  const { t } = useTranslation()
  const title = useId()
  const form = useFormContext<ReturnValues>()
  const line = useWatch({ control: form.control, name: `lines.${index}` })
  const errors = form.formState.errors.lines?.[index]
  if (!line) return null
  const named = `${line.name} ${variantName(line, line.kind, '')}`.trim()
  const messages = [errors?.variant_id?.message, errors?.quantity?.message, errors?.unit_cost?.message].filter(Boolean)

  return (
    <li aria-labelledby={title} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-end gap-3">
        <div id={title} className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5 self-center leading-tight">
          <bdi className="font-medium">{line.name}</bdi>
          <span className="block text-xs text-muted-foreground">
            <VariantLabel variant={line} kind={line.kind} /> ·{' '}
            <span dir="ltr" className="whitespace-nowrap">
              {line.sku}
            </span>
          </span>
          {line.returnable !== null && (
            <span className="text-xs text-muted-foreground">
              {t('purchases.returns.returnable')} <span dir="ltr">{line.returnable}</span>
            </span>
          )}
          <ShelfTag location={line.location} />
        </div>
        <label className="flex w-20 flex-col gap-1 text-xs text-muted-foreground">
          <span aria-hidden>{t('purchases.form.quantity')}</span>
          <Input
            {...form.register(`lines.${index}.quantity`)}
            aria-label={t('purchases.form.quantityOf', { name: named })}
            aria-invalid={Boolean(errors?.quantity)}
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            placeholder={linked ? '0' : '1'}
            className="tabular-nums"
          />
        </label>
        {!linked && costs && (
          <label className="flex w-32 flex-col gap-1 text-xs text-muted-foreground">
            <span aria-hidden>{t('purchases.form.unitCost')}</span>
            <Input
              {...form.register(`lines.${index}.unit_cost`)}
              aria-label={t('purchases.form.costOf', { name: named })}
              aria-invalid={Boolean(errors?.unit_cost)}
              dir="ltr"
              inputMode="decimal"
              autoComplete="off"
              placeholder={t('placeholders.averageCost')}
              className="tabular-nums"
            />
          </label>
        )}
        {!linked && (
          <Button
            type="button"
            variant="destructive-ghost"
            size="icon"
            aria-label={t('purchases.form.remove', { name: named })}
            onClick={onRemove}
          >
            <Trash2Icon aria-hidden />
          </Button>
        )}
      </div>
      {messages.length > 0 && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {messages.join(' ')}
        </p>
      )}
    </li>
  )
}
