import { FormProvider } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { usePageTitle } from '@/components/layout/pageTitle'
import { LeaveGuard } from '@/components/LeaveGuard'
import { OpenedInBanner } from '@/components/OpenedInBanner'
import { ScanLineEntry } from '@/components/ScanLineEntry'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Textarea } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { useAuth } from '@/lib/session'
import { useOpenedBranch } from '@/lib/useOpenedBranch'

import { TransferDestinationField } from './TransferDestinationField'
import { TransferLineRow } from './TransferLineRow'
import { useTransferForm } from './useTransferForm'

const card = 'flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5'

/**
 * `/stock/transfers/new` (`stock.transfer`): goods leave a branch now and arrive when the other receives. The branch is
 * the one active when the form opened (lessons: never half live, half frozen); Start over reopens it for the live one.
 */
export function TransferFormPage() {
  const { opened, restart } = useOpenedBranch()
  if (opened === null) return null
  return <TransferForm key={opened} branchId={opened} onRestart={restart} />
}

function TransferForm({ branchId, onRestart }: { branchId: string; onRestart: () => void }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const { form, lines, add, submit, setScanning, busy, saved } = useTransferForm(branchId)
  const errors = form.formState.errors
  const linesMessage = errors.lines?.message ?? errors.lines?.root?.message
  const name = me.branches.find((branch) => branch.id === branchId)?.name ?? ''
  const dirty = form.formState.isDirty || lines.fields.length > 0
  usePageTitle(t('transfers.form.title'))

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <PageHeader title={t('transfers.form.title')} description={t('transfers.form.from', { branch: name })} />
        <OpenedInBanner
          branchId={branchId}
          message={(branch) => t('transfers.form.openedIn', { branch })}
          dirty={dirty}
          busy={busy}
          onRestart={onRestart}
        />
        <section className={card} aria-label={t('transfers.form.details')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TransferDestinationField branchId={branchId} />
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
          <ScanLineEntry onAdd={add} onPending={setScanning} placeholder={t('placeholders.scan')} branchId={branchId} />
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
      <LeaveGuard when={dirty} saved={saved} />
    </FormProvider>
  )
}
