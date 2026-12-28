import { ArrowRightIcon, CloudOffIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { Loader } from '@/components/Loader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'

import { Phone } from './CustomerPhone'
import { useCustomer } from './hooks'

/** Minimal for now: who the customer is. The full page (family, prescriptions, attachments) comes next. */
export function CustomerDetailPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const customer = useCustomer(id)
  const back = (
    <Button asChild variant="outline">
      <Link to="/customers">
        <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
        {t('customers.backToList')}
      </Link>
    </Button>
  )

  if (!customer.data) {
    if (!customer.isError) return <Loader label={t('customers.detailLoading')} />
    return <EmptyState tone="danger" icon={CloudOffIcon} title={errorMessage(customer.error)} action={back} />
  }
  const { data } = customer
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={data.name} description={<span dir="ltr">{data.code}</span>} actions={back} />
      <section className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
        <Phone number={data.mobile} verified={data.mobile_verified} />
        <p className="text-sm text-muted-foreground">{t('customers.detailSoon')}</p>
      </section>
    </div>
  )
}
