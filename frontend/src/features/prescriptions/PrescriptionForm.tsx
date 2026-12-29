import { HistoryIcon, PrinterIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { FormProvider } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { dayLabel } from '@/lib/time'

import type { CustomerBrief, Prescription } from './api'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LinesSection, PurposeField } from './LinesSection'
import { PhotoDrop } from './PhotoDrop'
import { SourceFields } from './SourceFields'
import { usePrescriptionForm } from './usePrescriptionForm'

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5">
      <div>
        <h2 className="text-base font-bold">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

/** What the small values under each field are measured against: the latest prescription, or the original. */
function BaselineNote({ customer, original }: { customer: CustomerBrief; original: Prescription | null }) {
  const { t, i18n } = useTranslation()
  const base = original ?? customer.latest_prescription
  return (
    <p className="flex items-center gap-2 rounded-xl border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
      <HistoryIcon aria-hidden className="size-4 shrink-0" />
      {base ? (
        <span>
          {t(original ? 'prescriptions.form.comparedWithOriginal' : 'prescriptions.form.comparedWith', {
            number: base.number,
            date: dayLabel(i18n.language, base.examined_on),
          })}
        </span>
      ) : (
        t('prescriptions.form.noPrevious')
      )}
    </p>
  )
}

/** `branchId`: the shop the form was opened in, which the save, the photos and the examiners are of. */
type Props = { customer: CustomerBrief; original: Prescription | null; branchId: string | null }

/**
 * A prescription on one page: source, purpose, the OD/OS grids beside the baseline, photos, recall and notes, and a
 * sticky footer (Save, Save & print). A correction starts from the original and posts to `/correct`.
 */
export function PrescriptionForm({ customer, original, branchId }: Props) {
  const { t } = useTranslation()
  const rx = usePrescriptionForm({ customerId: customer.id, original, branchId })
  const { form, busy } = rx
  const baseline = original?.lines ?? customer.latest_prescription?.lines ?? null
  const examiners =
    original?.examiner && rx.examiners && !rx.examiners.some((person) => person.id === original.examiner!.id)
      ? [...rx.examiners, original.examiner]
      : rx.examiners
  const errors = form.formState.errors

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={rx.submit('page')} className="flex flex-col gap-5">
        <PageHeader
          title={
            original
              ? t('prescriptions.form.titleCorrect', { number: original.number })
              : t('prescriptions.form.titleNew')
          }
          description={
            <>
              <bdi>{customer.name}</bdi> ·{' '}
              <span dir="ltr" className="font-mono text-xs">
                {customer.code}
              </span>
              {original && <span className="block">{t('prescriptions.form.correctDescription')}</span>}
            </>
          }
        />
        <BaselineNote customer={customer} original={original} />
        <Card title={t('prescriptions.form.source')}>
          <SourceFields examiners={examiners} />
          <PurposeField />
        </Card>
        <Card title={t('prescriptions.form.values')} hint={t('prescriptions.form.valuesHint')}>
          <LinesSection
            tab={rx.tab}
            onTab={rx.setTab}
            baseline={baseline}
            baselinePd={original ? original.pd_binocular : customer.latest_prescription?.pd_binocular}
          />
        </Card>
        <Card title={t('prescriptions.form.more')}>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t('prescriptions.form.photos')}</span>
              <p className="text-xs text-muted-foreground">{t('prescriptions.form.photosHint')}</p>
              <PhotoDrop customerId={customer.id} branchId={branchId} photos={rx.photos} onChange={rx.setPhotos} />
            </div>
            <div className="flex flex-col gap-4">
              <Field
                label={t('prescriptions.form.recall')}
                hint={t('prescriptions.form.recallHint')}
                error={errors.recall_months?.message}
              >
                {(control) => (
                  <Input
                    {...control}
                    {...form.register('recall_months')}
                    dir="ltr"
                    inputMode="numeric"
                    className="w-32 text-start"
                    placeholder={t('prescriptions.form.recallPlaceholder')}
                  />
                )}
              </Field>
              <Field label={t('prescriptions.form.notes')} error={errors.notes?.message}>
                {(control) => (
                  <Textarea
                    {...control}
                    {...form.register('notes')}
                    maxLength={2000}
                    placeholder={t('prescriptions.form.notesPlaceholder')}
                  />
                )}
              </Field>
            </div>
          </div>
        </Card>
        <footer className="sticky bottom-(--tabbar-h) z-10 -mx-4 flex items-center justify-end gap-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <Button asChild variant="ghost" className="me-auto">
            <Link to={`/customers/${customer.id}?tab=prescriptions`}>{t('prescriptions.form.cancel')}</Link>
          </Button>
          <Button type="button" variant="outline" aria-disabled={busy || undefined} onClick={rx.submit('print')}>
            <PrinterIcon aria-hidden />
            {t('prescriptions.form.saveAndPrint')}
          </Button>
          <Button type="submit" loading={busy} aria-disabled={busy || undefined}>
            {t('prescriptions.form.save')}
          </Button>
        </footer>
      </form>
      <LeaveGuard when={rx.dirty} saved={rx.saved} />
    </FormProvider>
  )
}
