import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { latinDigits, normaliseScan } from '@/lib/barcode'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { useProductSearch, variantName, variantsOf, type FoundProduct, type VariantLookup } from '@/lib/variants'

import type { ScanRow } from './ScanResults'
import { useScanQueue } from './useScanQueue'

/** How long typing pauses before products are searched. */
const DELAY = 300

/** Digits, spaces and hyphens only: a code being scanned or typed, not a name to search as it grows. */
const looksLikeCode = (text: string) => /^[\d\s-]*$/.test(latinDigits(text))

/** The state behind `ScanLineEntry`: the text, the lookups in scan order, and the list to pick from. */
export function useScanEntry(
  onAdd: (variant: VariantLookup) => void,
  onUnknown?: (barcode: string) => void,
  fixedBranchId?: string | null,
) {
  const { t } = useTranslation()
  const live = useActiveBranch()
  const branchId = fixedBranchId === undefined ? live : fixedBranchId
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [variants, setVariants] = useState<VariantLookup[] | null>(null)
  const [active, setActive] = useState(0)
  const [problem, setProblem] = useState('')
  // A pick by name still waiting for its variants, and still wanted.
  const [choosing, setChoosing] = useState(false)
  const found = useProductSearch(query, branchId)

  const { add, mounted, pending, lookUp } = useScanQueue(onAdd, branchId, setProblem, onUnknown)
  // A pick waits for the product's variants. Its answer counts only if nothing was typed, scanned or closed meanwhile
  // (`turn` moved on), and no second pick is taken while it is on its way.
  const turn = useRef(0)
  const picking = useRef<number | null>(null)
  // The field takes the focus as the screen opens: the scanner types into whatever has it.
  useEffect(() => input.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    const words = text.trim()
    if (looksLikeCode(words)) return
    const timer = setTimeout(() => setQuery(words), DELAY)
    return () => clearTimeout(timer)
  }, [text])

  const close = () => {
    turn.current += 1
    setChoosing(false)
    setQuery('')
    setVariants(null)
    setActive(0)
  }

  const done = (variant: VariantLookup) => {
    setText('')
    close()
    add.current(variant)
    input.current?.focus()
  }

  const scan = (barcode: string) => {
    setText('')
    close()
    setProblem('')
    lookUp(barcode)
  }

  const choose = async (product: FoundProduct) => {
    const mine = turn.current
    if (picking.current === mine) return
    picking.current = mine
    setChoosing(true)
    const stale = () => !mounted.current || turn.current !== mine
    try {
      const list = await variantsOf(product, branchId)
      if (stale()) return
      if (list.length === 1) return done(list[0]!)
      setActive(0)
      if (list.length > 1) return setVariants(list)
      setProblem(t('scan.noVariants'))
      setQuery('')
    } catch (error) {
      if (!stale()) toast.error(errorMessage(error))
    } finally {
      if (picking.current === mine) {
        picking.current = null
        setChoosing(false)
      }
    }
  }

  const rows: ScanRow[] | null = variants
    ? variants.map((variant) => ({
        key: variant.id,
        title: variantName(variant, variant.product.kind, t('catalog.variants.default')),
        ltr: Boolean(variant.label),
        hint: `${variant.product.name} · ${variant.sku}`,
        aside: String(variant.quantity_here ?? 0),
      }))
    : query === ''
      ? null
      : (found.data ?? []).map((product) => ({
          key: product.id,
          title: product.name,
          hint: product.brand?.name,
          aside: product.code,
        }))

  const pick = (index: number) => {
    if (variants) {
      if (variants[index]) done(variants[index])
    } else {
      const product = found.data?.[index]
      if (product) void choose(product)
    }
  }

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const count = rows?.length ?? 0
    if (event.key === 'Enter') {
      // Never submits the document around the field.
      event.preventDefault()
      const words = text.trim()
      const barcode = normaliseScan(words)
      if (barcode !== null) scan(barcode)
      else if (!variants && words === query && found.isError && !found.data?.length) void found.refetch()
      else if (rows && (variants || words === query)) pick(active)
      else if (words !== '') setQuery(words)
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && count > 0) {
      event.preventDefault()
      setActive((active + (event.key === 'ArrowDown' ? 1 : -1) + count) % count)
    } else if (event.key === 'Escape' && (rows || text)) {
      event.preventDefault()
      if (rows) close()
      else setText('')
    }
  }

  return {
    input,
    text,
    type: (next: string) => {
      turn.current += 1
      setChoosing(false)
      setText(next)
      setProblem('')
      setVariants(null)
      setActive(0)
      if (next.trim() === '') setQuery('')
    },
    keyDown,
    close,
    results: rows,
    loading: found.isFetching,
    // A failed search is not an empty one. Offline the query waits, unasked.
    failure:
      variants || found.isFetching
        ? undefined
        : found.isError
          ? errorMessage(found.error)
          : found.isPaused
            ? t('errors.network')
            : undefined,
    active,
    setActive,
    pick,
    problem,
    /** Something scanned or picked is not added yet. */
    pending: pending > 0 || choosing,
  }
}
