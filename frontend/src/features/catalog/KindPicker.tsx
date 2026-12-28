import {
  CircleDotIcon,
  DropletIcon,
  GlassesIcon,
  LockIcon,
  PackageIcon,
  SunIcon,
  ViewIcon,
  type LucideIcon,
} from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import { useController, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { KINDS, type ProductKind } from './api'
import type { ProductFormValues } from './schema'

const ICONS: Record<ProductKind, LucideIcon> = {
  frame: GlassesIcon,
  sunglasses: SunIcon,
  spectacle_lens: CircleDotIcon,
  contact_lens: ViewIcon,
  solution: DropletIcon,
  accessory: PackageIcon,
}

/** The kind as cards, the first choice of a product; read-only once it has variants. */
export function KindPicker({ locked }: { locked: boolean }) {
  const { t } = useTranslation()
  const { control, setValue } = useFormContext<ProductFormValues>()
  const { field, fieldState } = useController({ control, name: 'kind' })

  if (locked && field.value !== '') {
    const Icon = ICONS[field.value]
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Icon aria-hidden className="size-5 text-primary" />
        <span className="font-bold">{t(`catalog.kinds.${field.value}`)}</span>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <LockIcon aria-hidden className="size-3.5" />
          {t('catalog.form.kindLocked')}
        </span>
      </div>
    )
  }

  return (
    <>
      <RadioGroup.Root
        value={field.value}
        onValueChange={(next) => {
          field.onChange(next)
          // Only a spectacle lens may be ordered from the lab.
          if (next !== 'spectacle_lens') setValue('stock_mode', 'stocked')
        }}
        aria-label={t('catalog.kind')}
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
      >
        {KINDS.map((kind) => {
          const Icon = ICONS[kind]
          return (
            <RadioGroup.Item
              key={kind}
              value={kind}
              className="flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-sm font-medium transition-colors hover:border-muted-foreground/40 data-[state=checked]:border-primary data-[state=checked]:bg-primary/8"
            >
              <Icon aria-hidden className="size-6 text-muted-foreground" />
              {t(`catalog.kinds.${kind}`)}
            </RadioGroup.Item>
          )
        })}
      </RadioGroup.Root>
      {fieldState.error && <p className="text-xs font-medium text-destructive">{fieldState.error.message}</p>}
    </>
  )
}
