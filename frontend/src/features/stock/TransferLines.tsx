import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { VariantLabel } from '@/components/VariantLabel'
import { formatMoney, mulMoney } from '@/lib/money'
import { productPath } from '@/lib/variants'

import type { Transfer } from './transferApi'

/** What travels: each item and how many; with `costs.view` (the keys are there) its cost when sent and the total. */
export function TransferLines({ transfer }: { transfer: Transfer }) {
  const { t, i18n } = useTranslation()
  const costed = transfer.value !== undefined
  const units = transfer.lines.reduce((sum, line) => sum + line.quantity, 0)

  return (
    <Table aria-label={t('transfers.view.lines')}>
      <TableHeader>
        <TableRow>
          <TableHead>{t('catalog.name')}</TableHead>
          <TableHead numeric>{t('transfers.form.quantity')}</TableHead>
          {costed && <TableHead numeric>{t('catalog.unitCost')}</TableHead>}
          {costed && <TableHead numeric>{t('stock.value')}</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {transfer.lines.map((line) => (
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
              <span dir="ltr">{line.quantity}</span>
            </TableCell>
            {costed && (
              <TableCell numeric>
                {line.unit_cost !== undefined && formatMoney(line.unit_cost, i18n.language)}
              </TableCell>
            )}
            {costed && (
              <TableCell numeric>
                {line.unit_cost !== undefined &&
                  formatMoney(mulMoney(line.unit_cost, line.quantity) ?? '', i18n.language)}
              </TableCell>
            )}
          </TableRow>
        ))}
        <TableRow className="font-bold">
          <TableCell>{t('transfers.view.total')}</TableCell>
          <TableCell numeric>
            <span dir="ltr">{units}</span>
          </TableCell>
          {costed && <TableCell numeric />}
          {costed && <TableCell numeric>{formatMoney(transfer.value ?? '', i18n.language)}</TableCell>}
        </TableRow>
      </TableBody>
    </Table>
  )
}
