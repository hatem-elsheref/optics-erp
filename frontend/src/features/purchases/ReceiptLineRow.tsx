import { Trash2Icon } from 'lucide-react'
import { useId } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Money } from '@/components/Money'
import { ShelfTag } from '@/components/ShelfTag'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { VariantLabel } from '@/components/VariantLabel'
import { dayLabel } from '@/lib/time'
import { variantName } from '@/lib/variants'

import { costText, lineTotal, type ReceiptValues } from './receiptSchema'

type Props = { index: number; onRemove: () => void }

/** One item received: how many, what a unit cost (from the last invoice when there is one), and the line's total. */
export function ReceiptLineRow({ index, onRemove }: Props) {
  const { t, i18n } = useTranslation()
  const title = useId()
  const form = useFormContext<ReceiptValues>()
  const line = useWatch({ control: form.control, name: `lines.${index}` })
  const errors = form.formState.errors.lines?.[index]
  if (!line) return null

  const named = `${line.name} ${variantName(line, line.kind, '')}`.trim()
  const total = lineTotal(line)
  const messages = [errors?.variant_id?.message, errors?.quantity?.message, errors?.unit_cost?.message].filter(Boolean)

  return (
    <li aria-labelledby={title} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-end gap-3">
        <div id={title} className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5 self-center leading-tight">
          <span className="flex flex-wrap items-center gap-2">
            <bdi className="font-medium">{line.name}</bdi>
            {line.archived && <Badge tone="neutral">{t('purchases.form.archived')}</Badge>}
          </span>
          <span className="block text-xs text-muted-foreground">
            <VariantLabel variant={line} kind={line.kind} /> ·{' '}
            <span dir="ltr" className="whitespace-nowrap tabular-nums">
              {line.sku}
            </span>
          </span>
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
            placeholder="1"
            className="tabular-nums"
          />
        </label>
        <label className="flex w-32 flex-col gap-1 text-xs text-muted-foreground">
          <span aria-hidden>{t('purchases.form.unitCost')}</span>
          <Input
            {...form.register(`lines.${index}.unit_cost`)}
            aria-label={t('purchases.form.costOf', { name: named })}
            aria-invalid={Boolean(errors?.unit_cost)}
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            placeholder={t('placeholders.unitCost')}
            className="tabular-nums"
          />
        </label>
        <span className="flex h-(--control-h) min-w-24 items-center justify-end text-sm font-medium">
          {total === null ? <span className="text-muted-foreground">—</span> : <Money value={total} />}
        </span>
        <Button
          type="button"
          variant="destructive-ghost"
          size="icon"
          aria-label={t('purchases.form.remove', { name: named })}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
      {line.last && (
        <p className="text-xs text-muted-foreground">
          {t('purchases.form.lastPrice', { date: dayLabel(i18n.language, line.last.on) })}{' '}
          <span dir="ltr" className="tabular-nums">
            {costText(line.last.cost)}
          </span>
        </p>
      )}
      {messages.length > 0 && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {messages.join(' ')}
        </p>
      )}
    </li>
  )
}
