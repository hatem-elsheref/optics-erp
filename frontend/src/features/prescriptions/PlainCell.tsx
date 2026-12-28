import { Controller, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

import { PRISM_BASES, type Eye, type Kind, type PrescriptionFormValues } from './schema'

type Props = { kind: Kind; eye: Eye; column: 'prism_base' | 'va' | 'brand'; label: string }

/** A text value of a line (VA, brand) or the prism base: kept on the form as typed, not stepped. */
export function PlainCell({ kind, eye, column, label }: Props) {
  const { t, i18n } = useTranslation()
  const { control, register, getFieldState, formState } = useFormContext<PrescriptionFormValues>()
  const name = `${kind}.${eye}.${column}` as const
  const error = getFieldState(name, formState).error?.message
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {column === 'prism_base' ? (
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <Select
              ref={field.ref}
              value={field.value}
              onChange={field.onChange}
              aria-label={label}
              aria-invalid={Boolean(error)}
              placeholder={t('prescriptions.placeholders.base')}
              options={[
                { value: '', label: t('prescriptions.bases.none') },
                ...PRISM_BASES.map((base) => ({ value: base, label: t(`prescriptions.bases.${base}`) })),
              ]}
            />
          )}
        />
      ) : (
        <Input
          {...register(name)}
          dir="ltr"
          aria-label={label}
          aria-invalid={Boolean(error)}
          maxLength={column === 'va' ? 10 : 80}
          className="text-center font-medium"
          placeholder={t(`prescriptions.placeholders.${column}`)}
        />
      )}
      {error && (
        <p dir={i18n.dir()} className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
