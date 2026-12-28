import { useTranslation } from 'react-i18next'

import { errorMessage } from '@/api/errors'
import { EmptyValue } from '@/components/ui/empty-value'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { RowsSkeleton } from '@/components/ui/skeleton'
import { dayLabel } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { Compared, PrescriptionItem } from './api'
import { useCompare } from './hooks'
import { displayValue, formatChange, toUnits } from './optical'
import { EYES, KINDS, type Kind } from './schema'

const VALUES = ['sph', 'cyl', 'axis', 'add'] as const

/** A server delta ("0.00", "-1.25", "0") that is not zero, read as text, never as a float. */
const moved = (change: string) => (toUnits(change, change.split('.')[1]?.length ?? 0) ?? 0) !== 0

function Change({ value, field }: { value: string | null; field: (typeof VALUES)[number] }) {
  const { t } = useTranslation()
  if (value === null) return <EmptyValue />
  const units = toUnits(value, value.split('.')[1]?.length ?? 0) ?? 0
  const big = field === 'sph' && Math.abs(toUnits(value, 2) ?? 0) >= 100
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
      <span
        dir="ltr"
        className={cn('font-medium', big ? 'text-warning' : units !== 0 ? 'text-primary' : 'text-muted-foreground')}
      >
        {field === 'axis' && units !== 0 ? `${formatChange(value)}°` : formatChange(value)}
      </span>
      {big && <span className="text-xs font-medium text-warning">{t('prescriptions.form.bigChange')}</span>}
    </span>
  )
}

function KindTable({ kind, data }: { kind: Kind; data: Compared }) {
  const { t, i18n } = useTranslation()
  const line = (item: PrescriptionItem, eye: string) =>
    item.lines.find((each) => each.kind === kind && each.eye === eye)
  const head = (item: PrescriptionItem) => (
    <span className="flex flex-col">
      <span>{dayLabel(i18n.language, item.examined_on)}</span>
      <span dir="ltr" className="font-mono text-xs">
        {item.number}
      </span>
    </span>
  )
  return (
    // Left to right in every language, as the grid on paper; the caption reads with the page.
    <table dir="ltr" className="w-full text-sm tabular-nums">
      <caption dir={i18n.dir()} className="pb-2 text-start text-sm font-bold">
        {t(`prescriptions.kinds.${kind}`)}
      </caption>
      <thead>
        <tr className="border-b text-xs text-muted-foreground">
          <th scope="col" className="py-2 text-start font-medium">
            {t('prescriptions.compare.value')}
          </th>
          <th scope="col" className="py-2 text-end font-medium">
            {head(data.a)}
          </th>
          <th scope="col" className="py-2 text-end font-medium">
            {head(data.b)}
          </th>
          <th scope="col" className="py-2 text-end font-medium">
            {t('prescriptions.form.change')}
          </th>
        </tr>
      </thead>
      {EYES.map((eye) => {
        const from = line(data.a, eye)
        const to = line(data.b, eye)
        return (
          <tbody key={eye} className="border-b last:border-b-0">
            <tr>
              <th colSpan={4} scope="rowgroup" dir={i18n.dir()} className="pt-3 pb-1 text-start text-xs font-bold">
                {t(`prescriptions.eyes.${eye}`)}
              </th>
            </tr>
            {VALUES.map((value) => {
              const show = (side: typeof from) =>
                !side ? (
                  t('prescriptions.compare.noLine')
                ) : side[value] === null ? (
                  <EmptyValue />
                ) : (
                  displayValue(value, String(side[value]))
                )
              const change = data.deltas[eye][kind][value]
              return (
                <tr key={value} className={cn(change !== null && moved(change) && 'bg-primary/6')}>
                  <th scope="row" className="py-1.5 ps-2 text-start font-medium">
                    {t(`prescriptions.values.${value}`)}
                  </th>
                  <td dir="ltr" className="py-1.5 text-end">
                    {show(from)}
                  </td>
                  <td dir="ltr" className="py-1.5 text-end">
                    {show(to)}
                  </td>
                  <td className="py-1.5 pe-2 text-end">
                    <Change value={change} field={value} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        )
      })}
    </table>
  )
}

type Props = { pair: readonly [string, string]; returnFocus: HTMLElement; onClose: () => void }

/** Two prescriptions side by side, older to newer, the server's deltas marked: accent for a change, warning for a big SPH. */
export function CompareView({ pair, returnFocus, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const compare = useCompare(pair)
  const data = compare.data
  const kinds = data
    ? KINDS.filter((kind) => [...data.a.lines, ...data.b.lines].some((line) => line.kind === kind))
    : []

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="end"
        showClose
        className="w-[min(40rem,calc(100vw-1rem))]"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus.focus()
        }}
      >
        <header className="border-b px-6 pt-5 pb-4 pe-14">
          <SheetTitle className="text-lg">{t('prescriptions.compare.title')}</SheetTitle>
          <SheetDescription className="mt-0.5">
            {data
              ? t('prescriptions.compare.description', {
                  from: dayLabel(i18n.language, data.a.examined_on),
                  to: dayLabel(i18n.language, data.b.examined_on),
                })
              : t('prescriptions.timeline.pickTwo')}
          </SheetDescription>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
          {compare.isPending && <RowsSkeleton rows={6} />}
          {compare.isError && <p className="text-sm text-destructive">{errorMessage(compare.error)}</p>}
          {data && kinds.map((kind) => <KindTable key={kind} kind={kind} data={data} />)}
        </div>
      </SheetContent>
    </Sheet>
  )
}
