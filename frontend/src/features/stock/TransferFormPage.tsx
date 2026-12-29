import { Controller, FormProvider } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { BranchIcon } from '@/components/layout/BranchSwitcher'
import { LeaveGuard } from '@/components/LeaveGuard'
import { ScanLineEntry } from '@/components/ScanLineEntry'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { Select } from '@/components/ui/select'
import { useAuth } from '@/lib/session'

import { useDestinations } from './transferHooks'
import { TransferLineRow } from './TransferLineRow'
import { useTransferForm } from './useTransferForm'

const card = 'flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5'

/** `/stock/transfers/new` (`stock.transfer`): goods leave the active branch now and arrive when the other receives. */
export function TransferFormPage() {
  const { t } = useTranslation()
  const { activeBranch } = useAuth()
  const { form, lines, add, submit, setScanning, busy, saved } = useTransferForm()
  const destinations = useDestinations()
  const errors = form.formState.errors
  const linesMessage = errors.lines?.message ?? errors.lines?.root?.message
  const options = (destinations.data ?? []).map((branch) => ({
    value: branch.id,
    label: branch.name,
    hint: branch.kind === 'warehouse' ? t('transfers.form.warehouse') : undefined,
    picture: <BranchIcon kind={branch.kind} className="size-4 text-muted-foreground" />,
  }))

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <PageHeader
          title={t('transfers.form.title')}
          description={t('transfers.form.from', { branch: activeBranch?.name ?? '' })}
        />
        <section className={card} aria-label={t('transfers.form.details')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="to_branch_id"
              render={({ field }) => (
                <Field label={t('transfers.form.to')} required error={errors.to_branch_id?.message}>
                  {(control) => (
                    <Select
                      {...control}
                      value={field.value}
                      onChange={field.onChange}
                      options={options}
                      placeholder={
                        destinations.data?.length === 0
                          ? t('transfers.form.noDestinations')
                          : t('placeholders.transferTo')
                      }
                      disabled={destinations.data?.length === 0}
                    />
                  )}
                </Field>
              )}
            />
            <Field label={t('transfers.form.note')} error={errors.note?.message}>
              {(control) => (
                <Textarea
                  {...control}
                  {...form.register('note')}
                  rows={1}
                  maxLength={2000}
                  placeholder={t('placeholders.transferNote')}
                />
              )}
            </Field>
          </div>
        </section>
        <section className={card} aria-label={t('transfers.form.lines')}>
          <h2 className="text-base font-bold">{t('transfers.form.lines')}</h2>
          <ScanLineEntry onAdd={add} onPending={setScanning} placeholder={t('placeholders.scan')} />
          {lines.fields.length > 0 && (
            <ul className="divide-y">
              {lines.fields.map((field, index) => (
                <TransferLineRow key={field.id} index={index} onRemove={() => lines.remove(index)} />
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
            <Link to="/stock/transfers">{t('common.cancel')}</Link>
          </Button>
          <Button type="submit" loading={busy} aria-disabled={busy || undefined}>
            {t('transfers.form.send')}
          </Button>
        </footer>
      </form>
      <LeaveGuard when={form.formState.isDirty || lines.fields.length > 0} saved={saved} />
    </FormProvider>
  )
}
