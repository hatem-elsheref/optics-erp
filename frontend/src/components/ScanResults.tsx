/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the ARIA combobox's listbox: the keys are the scan field's. */
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

/** `ltr`: the title is a variant's label, written left to right; a product's name takes its own direction. */
export type ScanRow = { key: string; title: string; ltr?: boolean; hint?: string; aside?: string }

type Props = {
  id: string
  rows: ScanRow[]
  active: number
  loading: boolean
  /** Why there is nothing to show, when the search did not answer. */
  failure?: string
  onHover: (index: number) => void
  onPick: (index: number) => void
}

/** The list under the scan field: products found by name, then the variants of the one chosen. */
export function ScanResults({ id, rows, active, loading, failure, onHover, onPick }: Props) {
  const { t } = useTranslation()

  return (
    <div
      data-floating-panel=""
      // A press must not take the focus from the scan field.
      onMouseDown={(event) => event.preventDefault()}
      className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-[var(--shadow-pop)]"
    >
      {rows.length === 0 &&
        (failure ? (
          <p role="alert" className="px-2.5 py-2 text-sm font-medium text-destructive">
            {failure}
          </p>
        ) : (
          <p className="px-2.5 py-2 text-sm text-muted-foreground">
            {t(loading ? 'common.loading' : 'list.noResults')}
          </p>
        ))}
      <ul id={id} role="listbox" aria-label={t('scan.results')}>
        {rows.map((row, index) => (
          <li
            key={row.key}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseMove={() => onHover(index)}
            onClick={() => onPick(index)}
            className={cn(
              'flex min-h-9 cursor-default items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm',
              index === active && 'bg-accent text-accent-foreground',
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="block break-words">
                <bdi dir={row.ltr ? 'ltr' : undefined}>{row.title}</bdi>
              </span>
              {row.hint && <bdi className="block text-xs text-muted-foreground">{row.hint}</bdi>}
            </span>
            {row.aside && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{row.aside}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
