import { Controller, FormProvider } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { usePageTitle } from '@/components/layout/pageTitle'
import { screens } from '@/components/layout/screens'
import { LeaveGuard } from '@/components/LeaveGuard'
import { OpenedInBanner } from '@/components/OpenedInBanner'
import { ScanLineEntry } from '@/components/ScanLineEntry'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { DatePicker } from '@/components/ui/date-picker'
import { Field } from '@/components/ui/field'
import { Input, Textarea } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/lib/session'
import { receiptPath, useAllSuppliers } from '@/lib/suppliers'
import { cairoToday } from '@/lib/time'

import type { Receipt } from './api'
import { ReturnLineRow } from './ReturnLineRow'
import { useReturnForm } from './useReturnForm'

const card = 'flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5'

type Props = {
  receipt: Receipt | null
  /** Where it is recorded: the branch opened in (blank) or the receipt's. */
  branchId: string
  /** Blank only: Start over in the live branch. */
  onRestart?: () => void
}

/** A return to a supplier, from a receipt (`receipt`) or blank. */
export function ReturnForm({ receipt, branchId, onRestart }: Props) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const { form, lines, add, submit, setScanning, busy, saved } = useReturnForm(receipt, branchId)
  const suppliers = useAllSuppliers()
  const errors = form.formState.errors
  const linked = receipt !== null
  const linesMessage = errors.lines?.message ?? errors.lines?.root?.message
  const dirty = form.formState.isDirty || (!linked && lines.fields.length > 0)
  usePageTitle(
    t('purchases.returns.newTitle'),
    receipt
      ? [{ label: receipt.number ?? t('purchases.view.draft'), to: receiptPath(receipt) }]
      : [{ label: t('purchases.tabs.returns'), to: `${screens.purchases.path}?view=returns` }],
  )

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <PageHeader
          title={t('purchases.returns.newTitle')}
          description={
            receipt ? (
              <>
                {t('purchases.returns.fromReceipt')}{' '}
                <Link to={receiptPath(receipt)} dir="ltr" className="font-mono text-foreground hover:text-primary">
                  {receipt.number}
                </Link>{' '}
                · <bdi>{receipt.supplier.name}</bdi>
              </>
            ) : (
              t('purchases.returns.blankHint')
            )
          }
        />
        <OpenedInBanner
          branchId={branchId}
          message={(branch) => t('purchases.returns.openedIn', { branch })}
          dirty={dirty}
          busy={busy}
          onRestart={onRestart}
        />
        <section className={card} aria-label={t('purchases.form.details')}>
          <div className="grid gap-4 sm:grid-cols-2">
            {!linked && (
              <Controller
                control={form.control}
                name="supplier_id"
                render={({ field }) => (
                  <Field label={t('purchases.form.supplier')} required error={errors.supplier_id?.message}>
                    {(control) => (
                      <Combobox
                        {...control}
                        value={field.value}
                        onChange={field.onChange}
                        options={(suppliers.data ?? [])
                          .filter((s) => s.archived_at === null)
                          .map((s) => ({ value: s.id, label: s.name, hint: s.code }))}
                        loading={suppliers.isPending}
                        placeholder={t('placeholders.purchaseSupplier')}
                      />
                    )}
                  </Field>
                )}
              />
            )}
            <Controller
              control={form.control}
              name="returned_on"
              render={({ field }) => (
                <Field label={t('purchases.returns.returnedOn')} required error={errors.returned_on?.message}>
                  {(control) => <DatePicker {...control} {...field} max={cairoToday()} min={receipt?.received_on} />}
                </Field>
              )}
            />
            <Field
              label={t('purchases.returns.reason')}
              required
              error={errors.reason?.message}
              className="sm:col-span-2"
            >
              {(control) => (
                <Textarea
                  {...control}
                  {...form.register('reason')}
                  rows={2}
                  maxLength={500}
                  placeholder={t('placeholders.returnReason')}
                />
              )}
            </Field>
            {!linked && (
              <Field label={t('purchases.form.tax')} error={errors.tax?.message}>
                {(control) => (
                  <Input
                    {...control}
                    {...form.register('tax')}
                    dir="ltr"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={t('placeholders.tax')}
                  />
                )}
              </Field>
            )}
          </div>
        </section>
        <section className={card} aria-label={t('purchases.form.lines')}>
          <h2 className="text-base font-bold">{t('purchases.form.lines')}</h2>
          {linked && <p className="text-sm text-muted-foreground">{t('purchases.returns.linkedHint')}</p>}
          {!linked && (
            <ScanLineEntry
              onAdd={add}
              onPending={setScanning}
              placeholder={t('placeholders.scan')}
              branchId={branchId}
            />
          )}
          {lines.fields.length > 0 && (
            <ul className="divide-y">
              {lines.fields.map((field, index) => (
                <ReturnLineRow
                  key={field.id}
                  index={index}
                  linked={linked}
                  costs={can('purchases.manage')}
                  onRemove={() => lines.remove(index)}
                />
              ))}
            </ul>
          )}
          {linesMessage && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {linesMessage}
            </p>
          )}
        </section>
        <footer className="sticky bottom-(--tabbar-h) z-10 -mx-4 flex items-center justify-end gap-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <Button asChild variant="ghost" className="me-auto">
            <Link to={receipt ? receiptPath(receipt) : `${screens.purchases.path}?view=returns`}>
              {t('common.cancel')}
            </Link>
          </Button>
          <Button type="submit" loading={busy} aria-disabled={busy || undefined}>
            {t('purchases.returns.record')}
          </Button>
        </footer>
      </form>
      <LeaveGuard when={dirty} saved={saved} />
    </FormProvider>
  )
}
