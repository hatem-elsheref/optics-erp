import { CalendarClockIcon, GlassesIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { EmptyValue } from '@/components/ui/empty-value'
import { formatDiopter } from '@/lib/optical'

import type { Customer, LatestPrescription, PrescriptionLine } from './api'
import { Phone } from './CustomerPhone'
import { isOverdue, shortDate } from './format'

const VALUES = ['sph', 'cyl', 'axis', 'add'] as const

/** One kind's two eyes as a compact left-to-right grid: SPH CYL AXIS ADD. A value not given is an em dash. */
function LinesGrid({ kind, lines }: { kind: PrescriptionLine['kind']; lines: PrescriptionLine[] }) {
  const { t, i18n } = useTranslation()
  const rows = (['od', 'os'] as const).map((eye) => ({ eye, line: lines.find((line) => line.eye === eye) }))
  return (
    // Left to right in every language, as paper prescriptions; the caption reads with the page.
    <table dir="ltr" className="w-full text-sm tabular-nums">
      <caption dir={i18n.dir()} className="pb-1.5 text-start text-xs font-medium text-muted-foreground">
        {t(`customers.overview.${kind}`)}
      </caption>
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th scope="col" dir={i18n.dir()} className="py-1 text-start font-medium">
            {t('customers.overview.eye')}
          </th>
          {VALUES.map((value) => (
            <th key={value} scope="col" className="py-1 text-end font-medium uppercase" dir="ltr">
              {value}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.map(({ eye, line }) => (
          <tr key={eye}>
            <th scope="row" dir={i18n.dir()} className="py-1.5 text-start font-medium">
              {t(`customers.overview.${eye}`)}
            </th>
            {VALUES.map((value) => (
              <td key={value} dir="ltr" className="py-1.5 text-end">
                {/* Powers with their sign and a real minus ("−2.75", "+1.25"), as everywhere else; the axis as it is. */}
                {line?.[value] ? value === 'axis' ? line[value] : formatDiopter(line[value]) : <EmptyValue />}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function LatestCard({ latest }: { latest: LatestPrescription | null }) {
  const { t, i18n } = useTranslation()
  if (!latest) {
    return (
      <EmptyState
        icon={GlassesIcon}
        title={t('customers.overview.noPrescription')}
        description={t('customers.overview.noPrescriptionHint')}
      />
    )
  }
  const kinds = (['spectacle', 'contact'] as const).filter((kind) => latest.lines.some((line) => line.kind === kind))
  return (
    <section aria-label={t('customers.overview.latest')} className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">{t('customers.overview.latest')}</h2>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span dir="ltr" className="font-mono text-xs">
            {latest.number}
          </span>
          <span>{shortDate(latest.examined_on, i18n.language)}</span>
          <Badge tone="outline">
            {t(latest.source === 'in_shop' ? 'customers.overview.inShop' : 'customers.overview.external')}
          </Badge>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {kinds.map((kind) => (
          <LinesGrid key={kind} kind={kind} lines={latest.lines.filter((line) => line.kind === kind)} />
        ))}
      </div>
    </section>
  )
}

function NextExam({ customer }: { customer: Customer }) {
  const { t, i18n } = useTranslation()
  const due = customer.next_exam_due_on
  const overdue = isOverdue(due)
  return (
    <section className="flex items-start gap-3 rounded-2xl border bg-card p-5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
        <CalendarClockIcon aria-hidden className="size-4" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-sm font-medium text-muted-foreground">{t('customers.overview.nextExam')}</h2>
        <p className="flex flex-wrap items-center gap-2 text-base font-bold">
          {due ? shortDate(due, i18n.language) : t('customers.overview.noNextExam')}
          {overdue && <Badge tone="warning">{t('customers.overdue')}</Badge>}
        </p>
        {customer.last_exam_on && (
          <p className="text-xs text-muted-foreground">
            {t('customers.overview.lastExam', { date: shortDate(customer.last_exam_on, i18n.language) })}
          </p>
        )}
      </div>
    </section>
  )
}

function Details({ customer }: { customer: Customer }) {
  const { t } = useTranslation()
  const viaHolder = !customer.mobile && customer.contact_phone
  return (
    <section className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
      <h2 className="text-sm font-bold">{t('customers.overview.details')}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">{t('customers.mobile')}</dt>
        <dd>
          <Phone number={customer.mobile} verified={customer.mobile_verified} />
        </dd>
        <dt className="text-muted-foreground">{t('customers.mobileAlt')}</dt>
        <dd>
          <Phone number={customer.mobile_alt} verified />
        </dd>
        <dt className="text-muted-foreground">{t('customers.gender')}</dt>
        <dd>{customer.gender ? t(`customers.${customer.gender}`) : '—'}</dd>
      </dl>
      {viaHolder && (
        <p className="text-xs text-muted-foreground">
          {t('customers.overview.contactVia')}:{' '}
          <span dir="ltr" className="tabular-nums">
            {customer.contact_phone}
          </span>
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {t('customers.overview.createdAt', { branch: customer.created_branch.name })}
      </p>
    </section>
  )
}

/** The latest prescription, when the next exam is due, notes and contact details. */
export function CustomerOverview({ customer }: { customer: Customer }) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <div className="flex flex-col gap-5 xl:col-span-2">
        <LatestCard latest={customer.latest_prescription} />
        <section className="flex flex-col gap-2 rounded-2xl border bg-card p-5">
          <h2 className="text-sm font-bold">{t('customers.overview.notes')}</h2>
          <p className="text-sm whitespace-pre-line text-muted-foreground">
            {customer.notes ?? t('customers.overview.noNotes')}
          </p>
        </section>
      </div>
      <div className="flex flex-col gap-5">
        <NextExam customer={customer} />
        <Details customer={customer} />
      </div>
    </div>
  )
}
