import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { latinDigits, normaliseScan } from '@/lib/barcode'
import { useActiveBranch } from '@/lib/useActiveBranch'
import {
  lookupBarcode,
  useProductSearch,
  variantName,
  variantsOf,
  type FoundProduct,
  type VariantLookup,
} from '@/lib/variants'

import type { ScanRow } from './ScanResults'

/** How long typing pauses before products are searched. */
const DELAY = 300

/** Digits, spaces and hyphens only: a code being scanned or typed, not a name to search as it grows. */
const looksLikeCode = (text: string) => /^[\d\s-]*$/.test(latinDigits(text))

/** The state behind `ScanLineEntry`: the text, the lookups in scan order, and the list to pick from. */
export function useScanEntry(onAdd: (variant: VariantLookup) => void) {
  const { t } = useTranslation()
  const branchId = useActiveBranch()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [variants, setVariants] = useState<VariantLookup[] | null>(null)
  const [active, setActive] = useState(0)
  const [problem, setProblem] = useState('')
  const found = useProductSearch(query, branchId)

  // Scans keep coming while earlier ones are looked up: each is added, in the order scanned, by the parent's latest.
  const add = useRef(onAdd)
  const queue = useRef(Promise.resolve())
  const mounted = useRef(true)
  useEffect(() => {
    add.current = onAdd
  })
  // The field takes the focus as the screen opens: the scanner types into whatever has it.
  useEffect(() => input.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    const words = text.trim()
    if (looksLikeCode(words)) return
    const timer = setTimeout(() => setQuery(words), DELAY)
    return () => clearTimeout(timer)
  }, [text])

  const close = () => {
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
    const request = lookupBarcode(barcode, branchId)
    queue.current = queue.current.then(() =>
      request.then(
        ({ data }) => {
          if (mounted.current) add.current(data)
        },
        (error: unknown) => {
          if (!mounted.current) return
          if (error instanceof ApiError && error.status === 404) setProblem(`${t('scan.notFound')}: ${barcode}`)
          else toast.error(errorMessage(error))
        },
      ),
    )
  }

  const choose = async (product: FoundProduct) => {
    try {
      const list = await variantsOf(product, branchId)
      if (!mounted.current) return
      if (list.length === 1) return done(list[0]!)
      setActive(0)
      if (list.length > 1) return setVariants(list)
      setProblem(t('scan.noVariants'))
      setQuery('')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const rows: ScanRow[] | null = variants
    ? variants.map((variant) => ({
        key: variant.id,
        title: variantName(variant, variant.product.kind, t('catalog.variants.default')),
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
    active,
    setActive,
    pick,
    problem,
  }
}
