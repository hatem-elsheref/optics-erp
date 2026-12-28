import { PencilIcon, Trash2Icon, Grid3x3Icon } from 'lucide-react'
import { useState } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { gridBody, gridCount, type GridSpec } from './powerGrid'
import { PowerGridDialog } from './PowerGridDialog'
import type { ProductFormValues } from './schema'

/** A stocked lens's new powers: a grid set in its dialog, added when the product is saved. */
export function GridSection() {
  const { t } = useTranslation()
  const { control, setValue } = useFormContext<ProductFormValues>()
  const [kind, grid] = useWatch({ control, name: ['kind', 'grid'] })
  const [open, setOpen] = useState<HTMLElement | null>(null)
  const contact = kind === 'contact_lens'
  const set = (next: GridSpec | null) => setValue('grid', next, { shouldDirty: true })

  const summary = grid && Object.entries(gridBody(grid, contact))

  return (
    <div className="flex flex-col items-start gap-3">
      {grid ? (
        <div className="flex w-full flex-wrap items-center gap-3 rounded-xl border p-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-bold">{t('catalog.grid.count', { n: gridCount(grid) })}</span>
            <span dir="ltr" className="text-start text-xs text-muted-foreground tabular-nums">
              {summary!.map(([name, value]) => `${name.replace('_', ' ').toUpperCase()} ${value}`).join(' · ')}
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={(event) => setOpen(event.currentTarget)}>
            <PencilIcon aria-hidden />
            {t('common.edit')}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => set(null)}>
            <Trash2Icon aria-hidden />
            {t('catalog.grid.remove')}
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" onClick={(event) => setOpen(event.currentTarget)}>
          <Grid3x3Icon aria-hidden />
          {t('catalog.grid.open')}
        </Button>
      )}
      {open && (
        <PowerGridDialog
          contact={contact}
          initial={grid}
          returnFocus={open}
          onClose={() => setOpen(null)}
          onAdd={(next) => {
            set(next)
            setOpen(null)
          }}
        />
      )}
    </div>
  )
}
