import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { applyServerErrors, errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { useActiveBranch } from '@/lib/useActiveBranch'

import type { NewVariants, Product } from './api'
import { productPath } from './format'
import { useSaveProduct } from './hooks'
import { gridBody } from './powerGrid'
import {
  hasSizeLabel,
  isFrame,
  isLensKind,
  productSchema,
  toNewVariants,
  toProductBody,
  valuesFor,
  type ProductFormValues,
} from './schema'

/** `variants.<i>` of the request back to the row it came from; the whole-variant error goes to the row itself. */
function onRows(error: unknown, rows: number[]): unknown {
  if (!(error instanceof ApiError)) return error
  const errors = Object.fromEntries(
    Object.entries(error.errors).map(([key, value]) => {
      const match = /^variants\.(\d+)(?:\.(.+))?$/.exec(key)
      const row = match ? rows[Number(match[1])] : undefined
      return match && row !== undefined ? [`variants.${row}.${match[2] ?? 'row'}`, value] : [key, value]
    }),
  )
  return new ApiError(error.status, error.message, errors, error.retryAfter)
}

/**
 * The product form's state and save: create or change the product, then add its variants (rows or a power grid) or set
 * its size. Once the product is in, a retry changes it instead of adding another.
 */
export function useProductForm(product: Product | null, barcode?: string) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const [defaults] = useState(() => valuesFor(product, barcode))
  const form = useForm<ProductFormValues>({ resolver: zodResolver(productSchema(t)), defaultValues: defaults })
  const [savedId, setSavedId] = useState<string | null>(product?.id ?? null)
  const saved = useRef(false)

  const save = useSaveProduct(({ stage, error }, { rows }) => {
    if (stage === 'product') {
      const rest = applyServerErrors(form, error)
      if (rest) toast.error(rest)
      return
    }
    toast.error(t('catalog.form.savedNotVariants'))
    // A grid's errors have no field on the page (its dialog is closed): they are said aloud.
    if (stage === 'variants' && rows.length > 0) {
      const rest = applyServerErrors(form, onRows(error, rows))
      if (rest) toast.error(rest)
    } else toast.error(errorMessage(error))
  })

  const send = (values: ProductFormValues) => {
    if (save.isPending || branchId === null) return
    const kind = values.kind
    let variants: NewVariants | null = null
    let rows: number[] = []
    const archived = product !== null && product.archived_at !== null
    if (!archived && isFrame(kind)) {
      const made = toNewVariants(values.variants)
      rows = made.rows
      if (made.variants.length > 0) variants = { variants: made.variants }
    } else if (!archived && isLensKind(kind) && values.grid && toProductBody(values).stock_mode === 'stocked') {
      variants = { grid: gridBody(values.grid, kind === 'contact_lens') }
    }
    const label = values.size_label.trim()
    const relabel = hasSizeLabel(kind) && label !== defaults.size_label && (product?.variants.length ?? 1) === 1

    save.mutate(
      {
        id: savedId,
        body: toProductBody(values),
        variants,
        rows,
        sizeLabel: relabel ? label || null : undefined,
        branchId,
        onSaved: setSavedId,
      },
      {
        onSuccess: ({ id }) => {
          saved.current = true
          void navigate(productPath({ id }), { replace: true })
        },
      },
    )
  }
  const submit = (event: FormEvent) => void form.handleSubmit(send)(event)

  return { form, submit, busy: save.isPending, savedId, saved }
}
