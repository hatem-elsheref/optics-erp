/* oxlint-disable jsx-a11y/prefer-tag-over-role -- a combobox over our own list, not a <select>. */
import { ScanBarcodeIcon } from 'lucide-react'
import { useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import type { VariantLookup } from '@/lib/variants'

import { ScanResults } from './ScanResults'
import { useScanEntry } from './useScanEntry'

type Props = {
  /** Called once for each scan or pick; the parent adds a line, or one more to the line it already has. */
  onAdd: (variant: VariantLookup) => void
  placeholder: string
  disabled?: boolean
  /** Told while scans are still being looked up, so that the document is not saved without them. Keep it stable. */
  onPending?: (pending: boolean) => void
  /** A barcode no variant has; without it the field says "not found" under itself. */
  onUnknown?: (barcode: string) => void
  /** The branch whose stock and shelf the lookups read; the active one when left out. */
  branchId?: string | null
}

/**
 * The scanner-first way to add a line to a document. A barcode followed by Enter adds its variant at once; typed words
 * open a list of products to pick by name. The focus stays in the field, so the next scan needs no click.
 */
export function ScanLineEntry({ onAdd, placeholder, disabled, onPending, onUnknown, branchId }: Props) {
  const { t } = useTranslation()
  const list = useId()
  const scan = useScanEntry(onAdd, onUnknown, branchId)
  const open = scan.results !== null
  const current = scan.results?.length ? `${list}-${scan.active}` : undefined
  const waiting = scan.pending
  useEffect(() => onPending?.(waiting), [waiting, onPending])
  // A press on the document's save button must not take the focus while something is on its way: leaving the field
  // drops a pick still loading.
  const { input } = scan
  useEffect(() => {
    const form = input.current?.form
    if (!waiting || !form) return
    const hold = (event: MouseEvent) => {
      if ((event.target as Element).closest('button[type="submit"]')) event.preventDefault()
    }
    form.addEventListener('mousedown', hold)
    return () => form.removeEventListener('mousedown', hold)
  }, [waiting, input])

  return (
    <div className="relative">
      <Input
        ref={scan.input}
        icon={ScanBarcodeIcon}
        role="combobox"
        aria-label={t('scan.label')}
        aria-expanded={open}
        aria-controls={open ? list : undefined}
        aria-activedescendant={current}
        aria-autocomplete="list"
        autoComplete="off"
        enterKeyHint="search"
        placeholder={placeholder}
        disabled={disabled}
        value={scan.text}
        onChange={(event) => scan.type(event.target.value)}
        onKeyDown={scan.keyDown}
        onBlur={scan.close}
      />
      {open && (
        <ScanResults
          id={list}
          rows={scan.results!}
          active={scan.active}
          loading={scan.loading}
          failure={scan.failure}
          onHover={scan.setActive}
          onPick={scan.pick}
        />
      )}
      {scan.problem && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
          {scan.problem}
        </p>
      )}
    </div>
  )
}
