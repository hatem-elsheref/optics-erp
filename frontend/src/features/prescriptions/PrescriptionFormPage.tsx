import { ArchiveIcon, CloudOffIcon, FileQuestionIcon, FileCheck2Icon, WarehouseIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { usePageTitle } from '@/components/layout/pageTitle'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { CardSkeleton, RowsSkeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/lib/session'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { useActiveBranchKind } from '@/lib/useActiveBranchKind'

import type { CustomerBrief, Prescription } from './api'
import { useCustomerBrief, usePrescription } from './hooks'
import { PrescriptionForm } from './PrescriptionForm'

/** Loading, missing or failed, before there is anything to fill. */
function Waiting({ queries }: { queries: { error: unknown; isError: boolean; refetch: () => unknown }[] }) {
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
  return <div className="flex flex-col gap-5">{body}</div>
}

/** The trail's step back to the customer, once their name is here. */
const toCustomer = (customer: CustomerBrief | undefined) =>
  customer ? [{ label: customer.name, to: `${screens.customers.path}/${customer.id}?tab=prescriptions` }] : []

/**
 * The form, once there is a shop to record it in. While the active branch is a warehouse it says so and follows the
 * switcher; the first shop is the form's from then on, so a later switch neither takes away what was typed nor moves
 * the save and the photos elsewhere.
 */
function InShop({ customer, original }: { customer: CustomerBrief; original: Prescription | null }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const active = useActiveBranch()
  const kind = useActiveBranchKind()
  const [opened, setOpened] = useState(() => (kind === 'shop' ? { branchId: active } : null))
  if (opened === null) {
    if (kind === 'shop') setOpened({ branchId: active })
    return (
      <div className="flex flex-col gap-5">
        <EmptyState icon={WarehouseIcon} title={t('errors.branch_not_shop')} />
      </div>
    )
  }
  const elsewhere = opened.branchId !== active
  const name = me.branches.find((branch) => branch.id === opened.branchId)?.name
  return (
    <div className="flex flex-col gap-5">
      {elsewhere && (
        <output className="block rounded-xl border bg-warning/12 px-4 py-2.5 text-sm">
          {t('prescriptions.form.openedIn', { branch: name ?? '' })}
        </output>
      )}
      <PrescriptionForm customer={customer} original={original} branchId={opened.branchId} />
    </div>
  )
}

/** `/customers/:id/prescriptions/new`. An archived customer gets none (`customer_archived`). */
export function NewPrescriptionPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const customer = useCustomerBrief(id)
  usePageTitle(t('prescriptions.form.titleNew'), toCustomer(customer.data))
  if (!customer.data) return <Waiting queries={[customer]} />
  if (customer.data.archived_at) {
    return (
      <div className="flex flex-col gap-5">
        <EmptyState
          icon={ArchiveIcon}
          title={t('prescriptions.form.titleNew')}
          description={t('prescriptions.form.archived')}
        />
      </div>
    )
  }
  return <InShop key={id} customer={customer.data} original={null} />
}

/** `/prescriptions/:id/correct`: the original pre-filled; one already corrected points to its correction. */
export function CorrectPrescriptionPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const original = usePrescription(id)
  const customer = useCustomerBrief(original.data?.customer_id)
  usePageTitle(
    original.data && t('prescriptions.form.titleCorrect', { number: `\u2068${original.data.number}\u2069` }),
    [{ label: t('nav.customers'), to: screens.customers.path }, ...toCustomer(customer.data)],
  )
  if (!original.data || !customer.data) return <Waiting queries={[original, customer]} />
  const correction = original.data.corrected_by
  if (correction) {
    return (
      <div className="flex flex-col gap-5">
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
  return <InShop key={id} customer={customer.data} original={original.data} />
}
