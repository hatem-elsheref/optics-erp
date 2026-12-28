import { HistoryIcon, TriangleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { axisTurn, canonical, delta, displayValue, formatChange, toUnits, type OpticalField } from './optical'
import { opticalIssue } from './schema'

type Props = {
  id: string
  field: OpticalField
  /** The baseline's value; undefined when there is no baseline line to compare with. */
  previous: string | null | undefined
  current: string
}

/** How much a change is, as units of 0.01 (whole degrees for AXIS), or null when it cannot be said. */
function changeOf(field: OpticalField, previous: string | null, current: string): string | null {
  const now = canonical(current)
  if (previous === null || now === null) return null
  if (field === 'axis') {
    const turn = axisTurn(Number(previous), Number(now))
    return turn === null ? null : String(turn)
  }
  return delta(previous, now)
}

/**
 * One quiet line under a value: the baseline's value behind a clock ("⟲ −2.00"), and only when the value moved, the
 * change as a chip: the accent, or warning (with an icon and the words for a screen reader) when SPH moved 1.00 or more.
 * The card's note above says what the clock means; the word "before" is still read out.
 */
export function DeltaHint({ id, field, previous, current }: Props) {
  const { t } = useTranslation()
  if (previous === undefined || (previous === null && current.trim() === '')) return null
  const valid = opticalIssue(t, field, current) === null
  const change = valid ? changeOf(field, previous, current) : null
  const places = change?.split('.')[1]?.length ?? 0
  const moved = change !== null && toUnits(change, places) !== 0
  const big = field === 'sph' && change !== null && Math.abs(toUnits(change, 2) ?? 0) >= 100

  return (
    <p
      id={id}
      dir="ltr"
      className="flex h-5 items-center justify-center gap-1 overflow-hidden text-xs whitespace-nowrap text-muted-foreground tabular-nums"
    >
      <HistoryIcon aria-hidden className="size-3 shrink-0 opacity-70" />
      <span className="sr-only">{t('prescriptions.form.before')}</span>
      {previous === null ? <span>{t('common.empty')}</span> : <span>{displayValue(field, previous)}</span>}
      {moved && (
        <span
          className={cn(
            'inline-flex items-center gap-0.5 rounded-full px-1.5 leading-5 font-bold',
            big ? 'bg-warning/15 text-warning' : 'bg-primary/12 text-primary',
          )}
        >
          {big && <TriangleAlertIcon aria-hidden className="size-3" />}
          {field === 'axis' ? `${formatChange(change)}°` : formatChange(change)}
        </span>
      )}
      {big && <span className="sr-only">{t('prescriptions.form.bigChange')}</span>}
    </p>
  )
}
