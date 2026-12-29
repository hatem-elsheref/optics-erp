import { zodResolver } from '@hookform/resolvers/zod'
import { TagIcon } from 'lucide-react'
import type { FormEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { applyServerErrors } from '@/api/errors'
import { FormSheet, FormSheetCancel } from '@/components/FormSheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MultiCombobox } from '@/components/ui/multi-combobox'
import { useActiveBranch } from '@/lib/useActiveBranch'

import { KINDS, type Brand, type ProductKind } from './api'
import { useCreateBrand, useUpdateBrandKinds } from './hooks'

type Props = {
  /** The brand whose kinds change; without it a new brand is added. */
  brand?: Brand
  /** A new brand's name and kinds to start from (what was typed in a picker, the product's kind). */
  name?: string
  kinds?: ProductKind[]
  onClose: () => void
  onSaved?: (brand: Brand) => void
  returnFocus: (() => HTMLElement | null) | HTMLElement | null
}

/** A new brand (name and kinds), or the kinds of one already there. */
export function BrandFormSheet({ brand, name = '', kinds = [], onClose, onSaved, returnFocus }: Props) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const required = t('errors.required')
  const schema = z.object({
    name: z.string().refine((value) => brand !== undefined || value.trim() !== '', required),
    kinds: z.array(z.enum(KINDS)).min(1, required),
  })
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: brand?.name ?? name, kinds: brand?.kinds ?? kinds },
  })
  const create = useCreateBrand()
  const update = useUpdateBrandKinds()
  const busy = create.isPending || update.isPending

  const send = (values: z.infer<typeof schema>) => {
    if (busy || branchId === null) return
    const done = {
      onSuccess: (saved: Brand) => {
        toast.success(t('common.saved'))
        onSaved?.(saved)
        onClose()
      },
      onError: (error: unknown) => {
        const rest = applyServerErrors(form, error)
        if (rest) toast.error(rest)
      },
    }
    if (brand) update.mutate({ id: brand.id, kinds: values.kinds, branchId }, done)
    else create.mutate({ name: values.name.trim(), kinds: values.kinds, branchId }, done)
  }
  // Inside the product form, this form's submit would otherwise bubble (through the portal) to that one.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.stopPropagation()
    void form.handleSubmit(send)(event)
  }

  return (
    <FormSheet
      title={brand ? t('catalog.brands.editTitle') : t('catalog.brands.newTitle')}
      description={brand ? <bdi>{brand.name}</bdi> : t('catalog.brands.newHint')}
      icon={
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <TagIcon aria-hidden className="size-4" />
        </span>
      }
      onClose={onClose}
      busy={busy}
      dirty={form.formState.isDirty && !busy}
      returnFocus={returnFocus}
      onSubmit={submit}
      footer={
        <>
          <FormSheetCancel>{t('common.cancel')}</FormSheetCancel>
          <Button type="submit" loading={busy} aria-disabled={busy || undefined}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      {!brand && (
        <Field label={t('catalog.brands.name')} error={form.formState.errors.name?.message} required>
          {(control) => (
            <Input {...control} {...form.register('name')} maxLength={80} placeholder={t('placeholders.brandName')} />
          )}
        </Field>
      )}
      <Controller
        control={form.control}
        name="kinds"
        render={({ field, fieldState }) => (
          <Field
            label={t('catalog.brands.kinds')}
            hint={t('catalog.brands.kindsHint')}
            error={fieldState.error?.message}
            required
          >
            {(props) => (
              <MultiCombobox
                {...props}
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
                placeholder={t('placeholders.brandKinds')}
                options={KINDS.map((kind) => ({ value: kind, label: t(`catalog.kinds.${kind}`) }))}
              />
            )}
          </Field>
        )}
      />
    </FormSheet>
  )
}
