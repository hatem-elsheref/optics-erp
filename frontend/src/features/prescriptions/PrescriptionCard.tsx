import { ArrowLeftRightIcon, GitCompareArrowsIcon, PaperclipIcon, PencilLineIcon, PrinterIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { dayLabel } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { PrescriptionItem } from './api'
import { displayValue, addMonths } from './optical'
import { RxTable } from './RxTable'
import { KINDS } from './schema'

function CompareButton({
  label,
  pair,
  onCompare,
}: { label: string; pair: [string, string] } & Pick<Props, 'onCompare'>) {
  return (
    <Button variant="ghost" size="sm" onClick={(event) => onCompare(pair, event.currentTarget)}>
      <GitCompareArrowsIcon aria-hidden />
      {label}
    </Button>
  )
}

type Props = {
  item: PrescriptionItem
  selected: boolean
  /** Two are chosen already and this is not one of them. */
  full: boolean
  onSelect: (selected: boolean) => void
  canCorrect: boolean
  /** Opens the compare sheet for a pair, older first; `opener` gets the focus back. */
  onCompare: (pair: [string, string], opener: HTMLElement) => void
}

/**
 * One prescription in the history: when, from whom, what for, its values; correct, print, pick for compare, and compare
 * with its original or its correction (wherever in the history that one is: the sheet fetches the pair).
 */
export function PrescriptionCard({ item, selected, full, onSelect, canCorrect, onCompare }: Props) {
  const { t, i18n } = useTranslation()
  const [transposed, setTransposed] = useState(false)
  const corrected = item.corrected_by !== null
  const kinds = KINDS.filter((kind) => item.lines.some((line) => line.kind === kind))
  const hasCylinder = item.lines.some((line) => line.cyl !== null)
  const from = item.source === 'in_shop' ? item.examiner?.name : item.doctor_name
  const date = dayLabel(i18n.language, item.examined_on)

  return (
    <article
      id={`rx-${item.id}`}
      tabIndex={-1}
      aria-label={`${item.number} · ${date}`}
      className={cn(
        'flex scroll-mt-24 flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-5',
        selected && 'border-primary/60',
        corrected && 'bg-card/60',
      )}
    >
      <header className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <Checkbox
          checked={selected}
          disabled={full}
          onCheckedChange={(next) => onSelect(next === true)}
          aria-label={t('prescriptions.timeline.select', { number: item.number })}
          className="mt-1"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold">{date}</h3>
            <span dir="ltr" className="font-mono text-xs text-muted-foreground">
              {item.number}
            </span>
            <Badge tone="outline">{t(`prescriptions.sources.${item.source}`)}</Badge>
            {corrected && <Badge tone="neutral">{t('prescriptions.timeline.corrected')}</Badge>}
            {item.corrects_id && <Badge tone="outline">{t('prescriptions.timeline.correction')}</Badge>}
          </div>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {from && (
              <span>
                {t(item.source === 'in_shop' ? 'prescriptions.timeline.examiner' : 'prescriptions.timeline.doctor', {
                  name: from,
                })}
              </span>
            )}
            <span>
              {item.purpose
                .map((purpose) => t(`prescriptions.purposes.${purpose}`))
                .join(i18n.language === 'ar' ? '، ' : ', ')}
            </span>
            <span>{item.branch.name}</span>
            {item.attachments_count > 0 && (
              <span className="inline-flex items-center gap-1">
                <PaperclipIcon aria-hidden className="size-3" />
                {t('prescriptions.timeline.attachments', { count: item.attachments_count })}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {item.corrects_id && (
            <CompareButton
              label={t('prescriptions.timeline.compareOriginal')}
              pair={[item.corrects_id, item.id]}
              onCompare={onCompare}
            />
          )}
          {item.corrected_by && (
            <CompareButton
              label={t('prescriptions.timeline.compareCorrection')}
              pair={[item.id, item.corrected_by]}
              onCompare={onCompare}
            />
          )}
          {canCorrect && !corrected && (
            <Button asChild variant="ghost" size="sm">
              <Link to={`/prescriptions/${item.id}/correct`}>
                <PencilLineIcon aria-hidden />
                {t('prescriptions.timeline.correct')}
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link to={`/prescriptions/${item.id}/print`}>
              <PrinterIcon aria-hidden />
              {t('prescriptions.timeline.print')}
            </Link>
          </Button>
        </div>
      </header>
      <div className={cn('grid gap-4', kinds.length > 1 ? 'md:grid-cols-2' : 'max-w-2xl')}>
        {kinds.map((kind) => (
          <RxTable key={kind} kind={kind} lines={item.lines} transposed={transposed} />
        ))}
      </div>
      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {item.pd_binocular && (
          <span dir="auto">
            {t('prescriptions.timeline.pdBinocular', { value: displayValue('pd_binocular', item.pd_binocular) })}
          </span>
        )}
        <span>
          {t('prescriptions.timeline.recall', {
            date: dayLabel(i18n.language, addMonths(item.examined_on, item.recall_months)),
          })}
        </span>
        {item.notes && <bdi className="whitespace-pre-line">{item.notes}</bdi>}
        {hasCylinder && (
          <Button
            variant="ghost"
            size="sm"
            className="ms-auto"
            aria-pressed={transposed}
            title={t('prescriptions.timeline.transposeHint')}
            onClick={() => setTransposed((on) => !on)}
          >
            <ArrowLeftRightIcon aria-hidden />
            {t('prescriptions.timeline.transpose')}
          </Button>
        )}
      </footer>
    </article>
  )
}
