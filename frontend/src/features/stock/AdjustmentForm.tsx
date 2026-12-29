import type { ReactNode } from 'react'
import { FormProvider, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { usePageTitle } from '@/components/layout/pageTitle'
import { screens } from '@/components/layout/screens'
import { LeaveGuard } from '@/components/LeaveGuard'
import { OpenedInBanner } from '@/components/OpenedInBanner'
import { ScanLineEntry } from '@/components/ScanLineEntry'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { addMoney, formatMoney } from '@/lib/money'
import { useAuth } from '@/lib/session'

import { AdjustmentFields } from './AdjustmentFields'
import { AdjustmentLineRow } from './AdjustmentLines'
import type { Reason } from './api'
import { lineValue, type AdjustmentLine } from './schema'
import { useAdjustmentForm } from './useAdjustmentForm'

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5">
    <h2 className="text-base font-bold">{title}</h2>
    {children}
  </section>
)

/** What the stated costs come to; null while none is stated. */
const totalOf = (reason: Reason, lines: AdjustmentLine[], seesCosts: boolean) =>
  lines.reduce<string | null>((total, line) => {
    const value = lineValue(reason, line, seesCosts)
    return value === null ? total : addMoney(total ?? '0', value)
  }, null)

/** A new adjustment on one page: why and when, then the lines, scanned one after the other; sticky footer. */
export function AdjustmentForm({ branchId, onRestart }: { branchId: string; onRestart: () => void }) {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const { form, lines, add, submit, setScanning, busy, saved, seesCosts } = useAdjustmentForm(branchId)
  const dirty = lines.fields.length > 0 || form.formState.isDirty
  const [reason, values] = useWatch({ control: form.control, name: ['reason', 'lines'] })
  const total = totalOf(reason, values, seesCosts)
  const linesError = form.formState.errors.lines
  const message = linesError?.message ?? linesError?.root?.message
  usePageTitle(t('adjustment.title'), [{ label: t('adjustment.list'), to: `${screens.stock.path}/adjustments` }])

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <PageHeader
          title={t('adjustment.title')}
          description={t('adjustment.newHint', { branch: me.branches.find((b) => b.id === branchId)?.name ?? '' })}
        />
        <OpenedInBanner
          branchId={branchId}
          message={(branch) => t('adjustment.openedIn', { branch })}
          dirty={dirty}
          busy={busy}
          onRestart={onRestart}
        />
        <Card title={t('adjustment.details')}>
          <AdjustmentFields seesCosts={seesCosts} />
        </Card>
        <Card title={t('adjustment.lines')}>
          <ScanLineEntry onAdd={add} onPending={setScanning} placeholder={t('placeholders.scan')} branchId={branchId} />
          {lines.fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('adjustment.empty')}</p>
          ) : (
            <ul className="divide-y">
              {lines.fields.map((field, index) => (
                <AdjustmentLineRow
                  key={field.id}
                  index={index}
                  reason={reason}
                  seesCosts={seesCosts}
                  onRemove={() => lines.remove(index)}
                />
              ))}
            </ul>
          )}
          {message && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {message}
            </p>
          )}
          {total !== null && (
            <p className="flex items-baseline justify-end gap-2 border-t pt-3">
              <span className="text-sm text-muted-foreground">{t('adjustment.total')}</span>
              <span className="font-bold tabular-nums">{formatMoney(total, i18n.language)}</span>
            </p>
          )}
        </Card>
        <footer className="sticky bottom-(--tabbar-h) z-10 -mx-4 flex items-center justify-end gap-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <Button asChild variant="ghost" className="me-auto">
            <Link to={screens.stock.path}>{t('common.cancel')}</Link>
          </Button>
          <Button type="submit" loading={busy} aria-disabled={busy || undefined}>
            {t('adjustment.save')}
          </Button>
        </footer>
      </form>
      <LeaveGuard when={dirty} saved={saved} />
    </FormProvider>
  )
}
