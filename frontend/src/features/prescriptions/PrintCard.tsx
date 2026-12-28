import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { CustomerBrief, Prescription } from './api'
import { addMonths, displayValue, fullDate } from './optical'
import { QrCode } from './QrCode'
import { RxTable } from './RxTable'
import { KINDS } from './schema'

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  )
}

type Props = { prescription: Prescription; customer: CustomerBrief | undefined; shop: string }

/**
 * The A5 exam card, as paper in every theme (`.paper`): shop and branch, number and date, the customer with a QR of
 * their code, who examined or prescribed, the OD/OS values, PD, purpose, next exam and notes. In the UI language.
 */
export function PrintCard({ prescription: rx, customer, shop }: Props) {
  const { t, i18n } = useTranslation()
  const kinds = KINDS.filter((kind) => rx.lines.some((line) => line.kind === kind))
  const separator = i18n.language === 'ar' ? '، ' : ', '

  return (
    <article
      aria-label={t('prescriptions.print.title')}
      className="paper mx-auto flex min-h-[210mm] w-[148mm] max-w-full flex-col gap-5 rounded-sm border p-[10mm] print:min-h-0 print:w-auto print:rounded-none print:border-0 print:p-0"
    >
      <header className="flex items-start justify-between gap-4 border-b pb-4">
        <div className="min-w-0">
          <p className="text-lg font-extrabold">
            <bdi>{shop}</bdi>
          </p>
          <p className="text-sm text-muted-foreground">
            <bdi>{rx.branch.name}</bdi>
          </p>
        </div>
        <div className="text-end">
          <p className="text-sm font-bold">{t('prescriptions.print.title')}</p>
          <p dir="ltr" className="font-mono text-xs">
            {rx.number}
          </p>
          <p className="text-xs text-muted-foreground">{fullDate(i18n.language, rx.examined_on)}</p>
        </div>
      </header>

      <section className="flex items-start justify-between gap-4">
        <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3">
          <Item label={t('prescriptions.print.customer')}>
            <bdi>{rx.customer.name}</bdi>
          </Item>
          <Item label={t('prescriptions.print.code')}>
            <span dir="ltr" className="font-mono text-xs">
              {rx.customer.code}
            </span>
          </Item>
          <Item label={t('prescriptions.print.age')}>
            {customer?.age != null ? t('customers.page.years', { count: customer.age }) : '—'}
          </Item>
          {rx.source === 'in_shop' ? (
            <Item label={t('prescriptions.print.examiner')}>
              <bdi>{rx.examiner?.name ?? '—'}</bdi>
            </Item>
          ) : (
            <>
              <Item label={t('prescriptions.print.doctor')}>
                <bdi>{rx.doctor_name ?? '—'}</bdi>
              </Item>
              {rx.clinic_name && (
                <Item label={t('prescriptions.print.clinic')}>
                  <bdi>{rx.clinic_name}</bdi>
                </Item>
              )}
            </>
          )}
        </dl>
        <QrCode
          value={rx.customer.code}
          label={t('prescriptions.print.qr', { code: rx.customer.code })}
          className="size-24 shrink-0"
        />
      </section>

      <section className="flex flex-col gap-4">
        {kinds.map((kind) => (
          <RxTable key={kind} kind={kind} lines={rx.lines} className="rounded border" />
        ))}
      </section>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {rx.pd_binocular && (
          <Item label={t('prescriptions.print.pdBinocular')}>
            <span dir="ltr">{displayValue('pd_binocular', rx.pd_binocular)}</span>
          </Item>
        )}
        <Item label={t('prescriptions.print.purpose')}>
          {rx.purpose.map((purpose) => t(`prescriptions.purposes.${purpose}`)).join(separator)}
        </Item>
        <Item label={t('prescriptions.print.recall')}>
          {fullDate(i18n.language, addMonths(rx.examined_on, rx.recall_months))}
        </Item>
      </dl>
      {rx.notes && (
        <dl>
          <Item label={t('prescriptions.print.notes')}>
            <bdi className="whitespace-pre-line">{rx.notes}</bdi>
          </Item>
        </dl>
      )}
      <p className="mt-auto border-t pt-3 text-center text-xs text-muted-foreground">
        {t('prescriptions.print.footer')}
      </p>
    </article>
  )
}
