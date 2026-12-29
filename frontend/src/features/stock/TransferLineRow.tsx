import { Trash2Icon } from 'lucide-react'
import { useId } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { ShelfTag } from '@/components/ShelfTag'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { VariantLabel } from '@/components/VariantLabel'
import { variantName } from '@/lib/variants'

import type { TransferValues } from './transferSchema'

/** One item being sent: how many, beside what the branch holds and its shelf here. */
export function TransferLineRow({ index, onRemove }: { index: number; onRemove: () => void }) {
  const { t } = useTranslation()
  const title = useId()
  const form = useFormContext<TransferValues>()
  const line = useWatch({ control: form.control, name: `lines.${index}` })
  const error = form.formState.errors.lines?.[index]?.quantity?.message
  if (!line) return null
  const named = `${line.name} ${variantName(line, line.kind, '')}`.trim()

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
          {line.available !== null && (
            <span className="text-xs text-muted-foreground">
              {t('transfers.form.available')}{' '}
              <span dir="ltr" className="tabular-nums">
                {line.available}
              </span>
            </span>
          )}
          <ShelfTag location={line.location} />
        </div>
        <label className="flex w-24 flex-col gap-1 text-xs text-muted-foreground">
          <span aria-hidden>{t('transfers.form.quantity')}</span>
          <Input
            {...form.register(`lines.${index}.quantity`)}
            aria-label={t('transfers.form.quantityOf', { name: named })}
            aria-invalid={Boolean(error)}
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            placeholder="1"
            className="tabular-nums"
          />
        </label>
        <Button
          type="button"
          variant="destructive-ghost"
          size="icon"
          aria-label={t('transfers.form.remove', { name: named })}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </li>
  )
}
