import { ArrowRightIcon, CloudOffIcon, FileXIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { screens } from '@/components/layout/screens'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { VariantLabel } from '@/components/VariantLabel'
import { receiptPath, supplierPath } from '@/lib/suppliers'
import { dayLabel } from '@/lib/time'

import type { SupplierReturn } from './api'
import { useReturn } from './hooks'
import { costText } from './receiptSchema'

/** `/purchases/returns/:id`: one return to a supplier, read only (a return is never changed). */
export function ReturnPage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const query = useReturn(id)
  const missing = query.error instanceof ApiError && query.error.status === 404

  return (
    <div className="flex flex-col gap-5">
      <Button asChild variant="ghost" size="sm" className="self-start ps-2">
        <Link to={`${screens.purchases.path}?view=returns`}>
          <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
          {t('purchases.tabs.returns')}
        </Link>
      </Button>
      {query.data && <ReturnView value={query.data} />}
      {!query.data && query.isError && (
        <EmptyState
          tone={missing ? 'neutral' : 'danger'}
          icon={missing ? FileXIcon : CloudOffIcon}
          title={missing ? t('purchases.returns.notFound') : errorMessage(query.error)}
        />
      )}
      {!query.data && !query.isError && <RowsSkeleton rows={4} rowClass="h-12 rounded-xl" />}
    </div>
  )
}

function ReturnView({ value }: { value: SupplierReturn }) {
  const { t, i18n } = useTranslation()
  const lines = value.lines ?? []
  const costed = lines.some((line) => line.unit_cost !== undefined)

  return (
    <>
      <PageHeader
        title={<span dir="ltr">{value.number}</span>}
        description={
          <>
            <Link to={supplierPath(value.supplier)} className="font-medium text-foreground hover:text-primary">
              <bdi>{value.supplier.name}</bdi>
            </Link>{' '}
            · {dayLabel(i18n.language, value.returned_on)} · <bdi>{value.branch.name}</bdi>
            {value.goods_receipt && (
              <>
                {' '}
                · {t('purchases.returns.receipt')}{' '}
                <Link to={receiptPath(value.goods_receipt)} dir="ltr" className="font-mono text-xs hover:text-primary">
                  {value.goods_receipt.number}
                </Link>
              </>
            )}
          </>
        }
      />
      <p className="rounded-2xl border bg-card px-4 py-3 text-sm">
        <span className="text-muted-foreground">{t('purchases.returns.reason')}: </span>
        <bdi>{value.reason}</bdi>
      </p>
      <Table aria-label={t('purchases.view.lines')}>
        <TableHeader>
          <TableRow>
            <TableHead>{t('purchases.view.item')}</TableHead>
            <TableHead numeric>{t('purchases.view.quantity')}</TableHead>
            {costed && (
              <TableHead numeric className="max-sm:hidden">
                {t('purchases.view.unitCost')}
              </TableHead>
            )}
            {costed && <TableHead numeric>{t('purchases.view.lineTotal')}</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line) => (
            <TableRow key={line.id}>
              <TableCell>
                <bdi className="font-medium">{line.product.name}</bdi>
                <span className="block text-xs text-muted-foreground">
                  <VariantLabel variant={line.variant} kind={line.product.kind} /> ·{' '}
                  <span dir="ltr" className="whitespace-nowrap">
                    {line.variant.sku}
                  </span>
                </span>
              </TableCell>
              <TableCell numeric>
                <span dir="ltr">{line.quantity}</span>
              </TableCell>
              {costed && (
                <TableCell numeric className="max-sm:hidden">
                  {line.unit_cost !== undefined && <span dir="ltr">{costText(line.unit_cost)}</span>}
                </TableCell>
              )}
              {costed && <TableCell numeric>{line.value !== undefined && <Money value={line.value} />}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <dl className="flex flex-col gap-2 rounded-2xl border bg-card p-5 sm:ms-auto sm:w-80">
        {value.value !== undefined && (
          <div className="flex justify-between gap-3 text-sm">
            <dt className="text-muted-foreground">{t('purchases.returns.value')}</dt>
            <dd>
              <Money value={value.value} />
            </dd>
          </div>
        )}
        {value.tax !== null && (
          <div className="flex justify-between gap-3 text-sm">
            <dt className="text-muted-foreground">{t('purchases.view.tax')}</dt>
            <dd>
              <Money value={value.tax} />
            </dd>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3">
          <dt className="font-medium">{t('purchases.view.total')}</dt>
          <dd className="text-lg font-bold">
            <Money value={value.total} />
          </dd>
        </div>
        {value.goods_receipt && <p className="text-xs text-muted-foreground">{t('purchases.returns.totalHint')}</p>}
      </dl>
    </>
  )
}
