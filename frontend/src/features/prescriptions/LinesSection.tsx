import { CheckIcon, ContactIcon, GlassesIcon } from 'lucide-react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Segmented } from '@/components/ui/segmented'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

import type { Line } from './api'
import { ContactLinesGrid } from './ContactLinesGrid'
import { LinesGrid } from './LinesGrid'
import { OpticalInput } from './OpticalInput'
import { PURPOSES, type Purpose, type PrescriptionFormValues } from './schema'

/** One or more purposes, as chips that press on and off. */
export function PurposeField() {
  const { t } = useTranslation()
  const { control, formState } = useFormContext<PrescriptionFormValues>()
  const error = formState.errors.purpose?.message
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t('prescriptions.form.purpose')}</legend>
      <Controller
        control={control}
        name="purpose"
        render={({ field }) => (
          <div className="flex flex-wrap gap-2">
            {PURPOSES.map((purpose: Purpose) => {
              const on = field.value.includes(purpose)
              return (
                <button
                  key={purpose}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    field.onChange(on ? field.value.filter((item) => item !== purpose) : [...field.value, purpose])
                  }
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors [&_svg]:size-3.5',
                    on
                      ? 'border-primary/50 bg-primary/12 text-primary'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {on && <CheckIcon aria-hidden />}
                  {t(`prescriptions.purposes.${purpose}`)}
                </button>
              )
            })}
          </div>
        )}
      />
      {error && <p className="text-xs font-medium text-destructive">{error}</p>}
    </fieldset>
  )
}

/** The PD: one per eye (a column in the grid) or one for both eyes, here. */
function PdField({ baseline }: { baseline: string | null | undefined }) {
  const { t } = useTranslation()
  const { control } = useFormContext<PrescriptionFormValues>()
  const mode = useWatch<PrescriptionFormValues, 'pd_mode'>({ name: 'pd_mode' })
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t pt-4">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t('prescriptions.form.pdMode')}</span>
        <Controller
          control={control}
          name="pd_mode"
          render={({ field }) => (
            <Segmented
              label={t('prescriptions.form.pdMode')}
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: 'bino', label: t('prescriptions.form.pdBino') },
                { value: 'mono', label: t('prescriptions.form.pdMono') },
              ]}
            />
          )}
        />
      </div>
      {mode === 'bino' && (
        <div className="flex w-36 flex-col gap-2">
          <span aria-hidden className="text-sm font-medium">
            {t('prescriptions.form.pdBinocular')}
          </span>
          <OpticalInput
            name="pd_binocular"
            field="pd_binocular"
            label={t('prescriptions.form.pdBinocular')}
            previous={baseline}
          />
        </div>
      )}
    </div>
  )
}

type Props = {
  baseline: Line[] | null
  /** The baseline's binocular PD; undefined with no baseline. */
  baselinePd: string | null | undefined
}

/** The values: glasses and contact lenses in tabs, then the PD. */
export function LinesSection({ baseline, baselinePd }: Props) {
  const { t } = useTranslation()
  return (
    <Tabs defaultValue="spectacle" className="flex flex-col gap-4">
      <TabsList>
        <TabsTrigger value="spectacle">
          <GlassesIcon aria-hidden />
          {t('prescriptions.kinds.spectacle')}
        </TabsTrigger>
        <TabsTrigger value="contact">
          <ContactIcon aria-hidden />
          {t('prescriptions.kinds.contact')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="spectacle" className="flex flex-col gap-4">
        <LinesGrid baseline={baseline} />
        <PdField baseline={baselinePd} />
      </TabsContent>
      <TabsContent value="contact">
        <ContactLinesGrid baseline={baseline} />
      </TabsContent>
    </Tabs>
  )
}
