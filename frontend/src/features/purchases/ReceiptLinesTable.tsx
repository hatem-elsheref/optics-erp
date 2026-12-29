import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Money } from '@/components/Money'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { VariantLabel } from '@/components/VariantLabel'
import { productPath } from '@/lib/variants'
import { moneyHeader } from '@/lib/moneyHeader'

import type { Receipt } from './api'
import { costText } from './receiptSchema'

type Props = { receipt: Receipt; problems: Map<number, string> }

/**
 * The lines as received. Unit cost and line total only reach whoever may see them (the keys are absent otherwise). A
 * refused post or void names its line here.
 */
export function ReceiptLinesTable({ receipt, problems }: Props) {
  const { t } = useTranslation()
  const costed = receipt.lines.some((line) => line.unit_cost !== undefined)

  return (
    <Table aria-label={t('purchases.view.lines')}>
      <TableHeader>
        <TableRow>
          <TableHead>{t('purchases.view.item')}</TableHead>
          <TableHead numeric>{t('purchases.view.quantity')}</TableHead>
          {costed && (
            <TableHead numeric className="max-sm:hidden">
              {moneyHeader(t, t('purchases.view.unitCost'))}
            </TableHead>
          )}
          {costed && <TableHead numeric>{moneyHeader(t, t('purchases.view.lineTotal'))}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {receipt.lines.map((line, index) => (
          <TableRow key={line.id}>
            <TableCell>
              <Link to={productPath(line.product)} className="font-medium transition-colors hover:text-primary">
                <bdi>{line.product.name}</bdi>
              </Link>
              <span className="block text-xs text-muted-foreground">
                <VariantLabel variant={line.variant} kind={line.product.kind} /> ·{' '}
                <span dir="ltr" className="whitespace-nowrap">
                  {line.variant.sku}
                </span>
              </span>
              {problems.has(index) && (
                <span role="alert" className="mt-1 block text-xs font-medium text-destructive">
                  {problems.get(index)}
                </span>
              )}
            </TableCell>
            <TableCell numeric>
              <span dir="ltr">{line.quantity}</span>
            </TableCell>
            {costed && (
              <TableCell numeric className="max-sm:hidden">
                {line.unit_cost !== undefined && (
                  <span dir="ltr" className="tabular-nums">
                    {costText(line.unit_cost)}
                  </span>
                )}
              </TableCell>
            )}
            {costed && (
              <TableCell numeric>{line.line_total !== undefined && <Money value={line.line_total} />}</TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
