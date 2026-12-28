import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { normalize } from '@/lib/optical'

import {
  emptyGrid,
  GRID_FIELDS,
  gridCount,
  gridErrors,
  MAX_NEW,
  opticalOf,
  type GridErrors,
  type GridField,
  type GridSpec,
} from './powerGrid'

const LABELS = {
  sph_from: 'sphFrom',
  sph_to: 'sphTo',
  cyl_from: 'cylFrom',
  cyl_to: 'cylTo',
  axis: 'axis',
  add: 'addPower',
  bc: 'bc',
  dia: 'dia',
} as const

type Props = {
  contact: boolean
  initial: GridSpec | null
  onAdd: (spec: GridSpec) => void
  onClose: () => void
  /** Where the focus goes back to. */
  returnFocus: HTMLElement | null
}

/**
 * Every power between two spheres and two cylinders, counted as they are typed. More than 1,000 are refused here. Not a
 * form of its own: it sits inside the product's, and Enter must not save the page.
 */
export function PowerGridDialog({ contact, initial, onAdd, onClose, returnFocus }: Props) {
  const { t } = useTranslation()
  const [spec, setSpec] = useState<GridSpec>(initial ?? emptyGrid)
  const [errors, setErrors] = useState<GridErrors>({})
  const count = gridCount(spec)
  const tooMany = count !== null && count > MAX_NEW
  const fields = GRID_FIELDS.filter((name) => contact || (name !== 'bc' && name !== 'dia'))
  const set = (name: GridField, value: string) => setSpec((current) => ({ ...current, [name]: value }))

  const add = () => {
    const found = gridErrors(spec, contact)
    setErrors(found)
    if (Object.keys(found).length === 0 && !tooMany) onAdd(spec)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (!returnFocus?.isConnected) return
          event.preventDefault()
          returnFocus.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('catalog.grid.title')}</DialogTitle>
          <DialogDescription>{t('catalog.grid.hint')}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {fields.map((name) => (
            <Field
              key={name}
              label={t(`catalog.grid.${LABELS[name]}`)}
              error={errors[name] && t(`errors.${errors[name]}`)}
            >
              {(control) => (
                <Input
                  {...control}
                  name={name}
                  placeholder={t(`placeholders.${LABELS[name]}`)}
                  value={spec[name]}
                  onChange={(event) => set(name, event.target.value)}
                  onBlur={() => set(name, normalize(opticalOf(name), spec[name]))}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    add()
                  }}
                  dir="ltr"
                  inputMode="decimal"
                  autoComplete="off"
                  className="text-start tabular-nums"
                />
              )}
            </Field>
          ))}
        </div>
        <div aria-live="polite" className="text-sm">
          {count !== null && <p className="font-bold">{t('catalog.grid.count', { n: count })}</p>}
          {tooMany && <p className="text-destructive">{t('errors.grid_too_large', { max: MAX_NEW })}</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={add} aria-disabled={tooMany || undefined}>
            {t('catalog.grid.add')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
