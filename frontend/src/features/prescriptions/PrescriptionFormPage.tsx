import { ArrowRightIcon, ArchiveIcon, CloudOffIcon, FileQuestionIcon, FileCheck2Icon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { CardSkeleton, RowsSkeleton } from '@/components/ui/skeleton'

import { useCustomerBrief, usePrescription } from './hooks'
import { PrescriptionForm } from './PrescriptionForm'

function Back({ customerId }: { customerId: string | undefined }) {
  const { t } = useTranslation()
  if (!customerId) return null
  return (
    <Button asChild variant="ghost" size="sm" className="self-start ps-2">
      <Link to={`/customers/${customerId}?tab=prescriptions`}>
        <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
        {t('prescriptions.form.back')}
      </Link>
    </Button>
  )
}

/** Loading, missing or failed, before there is anything to fill. */
function Waiting({
  queries,
  customerId,
}: {
  queries: { error: unknown; isError: boolean; refetch: () => unknown }[]
  customerId?: string
}) {
  const { t } = useTranslation()
  const failed = queries.find((query) => query.isError)
  let body: ReactNode = (
    <>
      <RowsSkeleton rows={1} rowClass="h-16 rounded-2xl" />
      <CardSkeleton count={2} className="grid-cols-1" />
    </>
  )
  if (failed) {
    const missing = failed.error instanceof ApiError && failed.error.status === 404
    body = (
      <EmptyState
        tone={missing ? 'neutral' : 'danger'}
        icon={missing ? FileQuestionIcon : CloudOffIcon}
        title={missing ? t('prescriptions.form.notFound') : errorMessage(failed.error)}
        description={missing ? t('prescriptions.form.notFoundHint') : t('list.failedHint')}
        action={
          !missing && (
            <Button variant="outline" onClick={() => void failed.refetch()}>
              {t('common.retry')}
            </Button>
          )
        }
      />
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <Back customerId={customerId} />
      {body}
    </div>
  )
}

/** `/customers/:id/prescriptions/new`. An archived customer gets none (`customer_archived`). */
export function NewPrescriptionPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const customer = useCustomerBrief(id)
  if (!customer.data) return <Waiting queries={[customer]} customerId={id} />
  if (customer.data.archived_at) {
    return (
      <div className="flex flex-col gap-5">
        <Back customerId={id} />
        <EmptyState
          icon={ArchiveIcon}
          title={t('prescriptions.form.titleNew')}
          description={t('prescriptions.form.archived')}
        />
      </div>
    )
  }
  return <PrescriptionForm key={id} customer={customer.data} original={null} />
}

/** `/prescriptions/:id/correct`: the original pre-filled; one already corrected points to its correction. */
export function CorrectPrescriptionPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const original = usePrescription(id)
  const customer = useCustomerBrief(original.data?.customer_id)
  if (!original.data || !customer.data) {
    return <Waiting queries={[original, customer]} customerId={original.data?.customer_id} />
  }
  const correction = original.data.corrected_by
  if (correction) {
    return (
      <div className="flex flex-col gap-5">
        <Back customerId={original.data.customer_id} />
        <EmptyState
          icon={FileCheck2Icon}
          title={t('errors.already_corrected')}
          action={
            <Button asChild variant="outline">
              <Link to={`/prescriptions/${correction.id}/print`}>
                {t('prescriptions.form.openCorrection', { number: correction.number })}
              </Link>
            </Button>
          }
        />
      </div>
    )
  }
  return <PrescriptionForm key={id} customer={customer.data} original={original.data} />
}
