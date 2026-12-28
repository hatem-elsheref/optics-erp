import { ArrowRightIcon, CloudOffIcon, PrinterIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { Loader } from '@/components/Loader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useDocumentTitle } from '@/lib/documentTitle'
import { useAuth } from '@/lib/session'

import { useCustomerBrief, usePrescription } from './hooks'
import { PrintCard } from './PrintCard'

/** Only while this page is open: the printed page is A5 with a 10 mm margin. */
const PAGE_CSS = '@page { size: A5; margin: 10mm; }'

/**
 * `/prescriptions/:id/print`: the exam card alone, outside the app's shell, with a bar (back, print) that is not
 * printed. The browser prints it or saves it as PDF; `?print=1` (after "Save & print") opens its print dialog once the
 * card is drawn.
 */
export function PrintCardPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const { me } = useAuth()
  const query = usePrescription(id)
  const rx = query.data
  const customer = useCustomerBrief(rx?.customer_id)
  const printed = useRef(false)
  const ready = rx !== undefined && !customer.isPending
  useDocumentTitle(rx ? `${rx.number} · ${rx.customer.name}` : t('prescriptions.print.title'), me.tenant.name)

  useEffect(() => {
    if (!ready || printed.current || params.get('print') !== '1') return
    printed.current = true
    window.print()
  }, [ready, params])

  return (
    <div className="min-h-dvh bg-background px-4 py-6 print:p-0">
      <style>{PAGE_CSS}</style>
      <div data-print="hide" className="mx-auto mb-5 flex w-[148mm] max-w-full items-center gap-2">
        {rx && (
          <Button asChild variant="ghost" size="sm" className="ps-2">
            <Link to={`/customers/${rx.customer_id}?tab=prescriptions`}>
              <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
              {t('prescriptions.print.back')}
            </Link>
          </Button>
        )}
        <Button className="ms-auto" aria-disabled={!ready || undefined} onClick={() => ready && window.print()}>
          <PrinterIcon aria-hidden />
          {t('prescriptions.print.print')}
        </Button>
      </div>
      {query.isError ? (
        <EmptyState
          tone="danger"
          icon={CloudOffIcon}
          title={errorMessage(query.error)}
          description={t('prescriptions.form.notFoundHint')}
        />
      ) : rx ? (
        <PrintCard prescription={rx} customer={customer.data} shop={me.tenant.name} />
      ) : (
        <Loader />
      )}
    </div>
  )
}
