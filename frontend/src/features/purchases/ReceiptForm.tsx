import { useState, type ReactNode } from 'react'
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
import { useAuth } from '@/lib/session'
import { receiptPath } from '@/lib/suppliers'

import type { Receipt } from './api'
import { ReceiptFields } from './ReceiptFields'
import { ReceiptLineRow } from './ReceiptLineRow'
import { ReceiptTotals } from './ReceiptTotals'
import { UnknownBarcodeDialog } from './UnknownBarcodeDialog'
import { useReceiptForm } from './useReceiptForm'

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5">
    <h2 className="text-base font-bold">{title}</h2>
    {children}
  </section>
)

/** A receipt on one page: the supplier's invoice, the lines scanned one after another, the sums; sticky footer. */
type Props = {
  draft: Receipt | null
  /** The branch it is saved in: the one opened in, or the draft's. */
  branchId: string
  /** A new receipt: Start over in the live branch. */
  onRestart?: () => void
}

export function ReceiptForm({ draft, branchId, onRestart }: Props) {
  const { t } = useTranslation()
  const { can, me } = useAuth()
  const receipt = useReceiptForm(draft, branchId)
  const { form, lines } = receipt
  const supplierId = useWatch({ control: form.control, name: 'supplier_id' })
  const [unknown, setUnknown] = useState<string | null>(null)
  const linesError = form.formState.errors.lines
  const message = linesError?.message ?? linesError?.root?.message
  const scanFirst = supplierId === ''
  const dirty = lines.fields.length > 0 || form.formState.isDirty
  const branchName = me.branches.find((branch) => branch.id === branchId)?.name ?? ''
  usePageTitle(
    t(draft ? 'purchases.form.editTitle' : 'purchases.form.newTitle'),
    draft ? [{ label: draft.number ?? t('purchases.view.draft'), to: receiptPath(draft) }] : [],
  )

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={receipt.submit} className="flex flex-col gap-5">
        <PageHeader
          title={t(draft ? 'purchases.form.editTitle' : 'purchases.form.newTitle')}
          description={t('purchases.form.hint', { branch: branchName })}
        />
        <OpenedInBanner
          branchId={branchId}
          message={(branch) => t('purchases.form.openedIn', { branch })}
          dirty={dirty}
          busy={receipt.busy}
          onRestart={onRestart}
        />
        <Card title={t('purchases.form.details')}>
          <ReceiptFields draft={draft} onSupplier={receipt.onSupplier} />
        </Card>
        <Card title={t('purchases.form.lines')}>
          <ScanLineEntry
            onAdd={(variant) => {
              setUnknown(null)
              receipt.add(variant)
            }}
            onPending={receipt.setScanning}
            onUnknown={setUnknown}
            placeholder={t('placeholders.scan')}
            branchId={branchId}
          />
          {/* Without products.manage: who can add the item; the draft stays as it is. */}
          {unknown !== null && !can('products.manage') && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {t('purchases.unknown.noRight', { barcode: `\u2066${unknown}\u2069` })}
            </p>
          )}
          {scanFirst && lines.fields.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('purchases.form.pickSupplierFirst')}</p>
          )}
          {!scanFirst && lines.fields.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('purchases.form.empty')}</p>
          )}
          {lines.fields.length > 0 && (
            <ul className="divide-y">
              {lines.fields.map((field, index) => (
                <ReceiptLineRow key={field.id} index={index} onRemove={() => lines.remove(index)} />
              ))}
            </ul>
          )}
          {message && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {message}
            </p>
          )}
          <ReceiptTotals />
        </Card>
        <footer className="sticky bottom-(--tabbar-h) z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <Button asChild variant="ghost" className="me-auto">
            <Link to={draft ? receiptPath(draft) : screens.purchases.path}>{t('common.cancel')}</Link>
          </Button>
          <Button
            type="submit"
            variant="outline"
            aria-disabled={receipt.busy || undefined}
            onClick={receipt.intend(false)}
          >
            {t('purchases.form.saveDraft')}
          </Button>
          <Button
            type="submit"
            loading={receipt.busy}
            aria-disabled={receipt.busy || undefined}
            onClick={receipt.intend(true)}
          >
            {t('purchases.form.post')}
          </Button>
        </footer>
      </form>
      <LeaveGuard when={dirty} saved={receipt.saved} />
      {unknown !== null && can('products.manage') && (
        <UnknownBarcodeDialog barcode={unknown} onClose={() => setUnknown(null)} />
      )}
    </FormProvider>
  )
}
