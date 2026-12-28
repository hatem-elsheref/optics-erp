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
 * Under a value while typing: the baseline's value ("was −2.00") and the change from it, in the accent when it moved,
 * in warning with words when SPH moved by 1.00 or more.
 */
export function DeltaHint({ id, field, previous, current }: Props) {
  const { t, i18n } = useTranslation()
  if (previous === undefined || (previous === null && current.trim() === '')) return null
  const valid = opticalIssue(t, field, current) === null
  const change = valid ? changeOf(field, previous, current) : null
  const moved = change !== null && Number(toUnits(change, change.split('.')[1]?.length ?? 0)) !== 0
  const big = field === 'sph' && change !== null && Math.abs(toUnits(change, 2) ?? 0) >= 100

  return (
    <p
      id={id}
      // The grid is left to right; the words read with the page.
      dir={i18n.dir()}
      className="flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-muted-foreground tabular-nums"
    >
      <span>{t('prescriptions.form.before')}</span>
      {previous === null ? <span>{t('common.empty')}</span> : <span dir="ltr">{displayValue(field, previous)}</span>}
      {change !== null && (
        <span
          dir="ltr"
          className={cn('font-medium', big ? 'text-warning' : moved ? 'text-primary' : 'text-muted-foreground')}
        >
          {field === 'axis' && change !== '0' ? `${formatChange(change)}°` : formatChange(change)}
        </span>
      )}
      {big && <span className="font-medium text-warning">{t('prescriptions.form.bigChange')}</span>}
    </p>
  )
}
