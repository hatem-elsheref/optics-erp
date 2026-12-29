import { ArrowRightIcon, CloudOffIcon, FileXIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { screens } from '@/components/layout/screens'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { VariantLabel } from '@/components/VariantLabel'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatMoney, mulMoney } from '@/lib/money'
import { signed } from '@/lib/optical'
import { dayLabel } from '@/lib/time'
import { productPath } from '@/lib/variants'

import { useAdjustment } from './hooks'

/** A saved adjustment. It cannot be changed: a mistake is put right by another one. */
export function AdjustmentView({ id }: { id: string }) {
  const { t, i18n } = useTranslation()
  const query = useAdjustment(id)
  const adjustment = query.data
  const missing = query.error instanceof ApiError && query.error.status === 404
  // Cost keys are absent without `costs.view`, and null on a line going out.
  const costed = adjustment?.lines.some((line) => line.unit_cost != null) ?? false

  return (
    <div className="flex flex-col gap-5">
      <Button asChild variant="ghost" size="sm" className="self-start ps-2">
        <Link to={`${screens.stock.path}/adjustments`}>
          <ArrowRightIcon aria-hidden className="ltr:rotate-180" />
          {t('adjustment.list')}
        </Link>
      </Button>
      {!adjustment && query.isError && (
        <EmptyState
          tone={missing ? 'neutral' : 'danger'}
          icon={missing ? FileXIcon : CloudOffIcon}
          title={missing ? t('adjustment.notFound') : errorMessage(query.error)}
        />
      )}
      {!adjustment && !query.isError && <RowsSkeleton rows={4} rowClass="h-12 rounded-xl" />}
      {adjustment && (
        <>
          <PageHeader
            title={t('adjustment.title')}
            description={
              <>
                <span dir="ltr" className="font-mono text-xs">
                  {adjustment.number}
                </span>{' '}
                · {t(`adjustment.reasons.${adjustment.reason}`)} · {dayLabel(i18n.language, adjustment.adjusted_on)} ·{' '}
                <bdi>{adjustment.branch.name}</bdi> · <bdi>{adjustment.user.name}</bdi>
              </>
            }
          />
          {adjustment.note && (
            <p className="rounded-2xl border bg-card px-4 py-3 text-sm">
              <bdi>{adjustment.note}</bdi>
            </p>
          )}
          <Table aria-label={t('adjustment.lines')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('catalog.name')}</TableHead>
                <TableHead numeric>{t('catalog.quantity')}</TableHead>
                {costed && <TableHead numeric>{t('catalog.unitCost')}</TableHead>}
                {costed && <TableHead numeric>{t('stock.value')}</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {adjustment.lines.map((line) => (
                <TableRow key={line.id}>
                  <TableCell>
                    <Link to={productPath(line.product)} className="font-medium transition-colors hover:text-primary">
                      <bdi>{line.product.name}</bdi>
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      <VariantLabel variant={line.variant} kind={line.product.kind} /> ·{' '}
                      <span dir="ltr">{line.variant.sku}</span>
                    </span>
                  </TableCell>
                  <TableCell numeric>
                    <span dir="ltr">{signed(line.quantity)}</span>
                  </TableCell>
                  {costed && (
                    <TableCell numeric>
                      {line.unit_cost != null && formatMoney(line.unit_cost, i18n.language)}
                    </TableCell>
                  )}
                  {costed && (
                    <TableCell numeric>
                      {line.unit_cost != null &&
                        formatMoney(mulMoney(line.unit_cost, line.quantity) ?? '', i18n.language)}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  )
}
