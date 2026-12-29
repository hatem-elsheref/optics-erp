import { PrinterIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DataToolbar } from '@/components/data/DataToolbar'
import { ExportButton } from '@/components/data/ExportButton'
import { ListPager, ListStatus } from '@/components/ListStatus'
import { Button } from '@/components/ui/button'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { useAuth } from '@/lib/session'
import { dayLabel } from '@/lib/time'
import { useListParams } from '@/lib/useListParams'

import { useStatement } from './accountHooks'
import { statementExportPath, type Supplier } from './api'
import { StatementTable } from './StatementTable'

/** Only while the statement is open: it prints on A4 inside the shell's print view. */
const PAGE_CSS = '@page { size: A4; margin: 12mm; }'
const PARAMS = ['from', 'to'] as const

/** The account by document date with a running balance: a period, print and CSV. Shop-wide: each line its branch. */
export function StatementTab({ supplier }: { supplier: Supplier }) {
  const { t, i18n } = useTranslation()
  const { me } = useAuth()
  const params = useListParams(PARAMS)
  const { from, to } = params.values
  const list = useStatement(supplier.id, params.request)
  const page = list.data
  const day = (date: string) => dayLabel(i18n.language, date)
  const period =
    from || to
      ? t('suppliers.statement.period', { from: from ? day(from) : '…', to: to ? day(to) : '…' })
      : t('suppliers.statement.allTime')

  return (
    <div className="flex flex-col gap-4">
      <style>{PAGE_CSS}</style>
      <DataToolbar
        label={t('list.filters')}
        filtered={params.isFiltered([])}
        activeFilters={from || to ? 1 : 0}
        onClear={() => params.clear()}
        filters={<DateRangePicker value={{ from, to }} onChange={(range) => params.update(range)} />}
        end={
          <>
            <Button variant="outline" aria-disabled={!page || undefined} onClick={() => page && window.print()}>
              <PrinterIcon aria-hidden />
              {t('suppliers.statement.print')}
            </Button>
            <ExportButton
              path={statementExportPath(supplier.id)}
              params={params.sent}
              fallbackName={`statement-${supplier.code}.csv`}
            />
          </>
        }
      />
      {/* On paper only: whose statement, for when, from which shop. */}
      <header className="hidden flex-col gap-0.5 print:flex">
        <p className="text-sm text-muted-foreground">{me.tenant.name}</p>
        <h2 className="text-xl font-bold">{t('suppliers.statement.title', { name: supplier.name })}</h2>
        <p className="text-sm">
          <span dir="ltr">{supplier.code}</span> · {period}
        </p>
      </header>
      <p data-print="hide" className="text-xs text-muted-foreground">
        {t('suppliers.statement.sidesHint')}
      </p>
      {page && (
        <StatementTable page={page} stale={list.isPlaceholderData} footer={<ListPager list={list} paging={params} />} />
      )}
      {page && page.meta.last_page > 1 && (
        <p className="hidden text-xs text-muted-foreground print:block">
          {t('suppliers.statement.printedRows', {
            from: page.meta.from ?? 0,
            to: page.meta.to ?? 0,
            total: page.meta.total,
          })}
        </p>
      )}
      <ListStatus list={list} paging={params} columns={7} pager={false} />
    </div>
  )
}
