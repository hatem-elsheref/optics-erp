import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { lookupBarcode, type VariantLookup } from '@/lib/variants'

/**
 * The barcode lookups. Scans keep coming while earlier ones are looked up: each is added, in the order scanned, by the
 * parent's latest `onAdd`. Nothing is applied once the field is gone.
 */
export function useScanQueue(
  onAdd: (variant: VariantLookup) => void,
  branchId: string | null,
  setProblem: (problem: string) => void,
  onUnknown?: (barcode: string) => void,
) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(0)
  const add = useRef(onAdd)
  const unknown = useRef(onUnknown)
  const queue = useRef(Promise.resolve())
  const mounted = useRef(true)
  useEffect(() => {
    add.current = onAdd
    unknown.current = onUnknown
  })
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const lookUp = (barcode: string) => {
    setPending((count) => count + 1)
    // Handled from the start: an answer that waits its turn is never an unhandled rejection.
    const answer = lookupBarcode(barcode, branchId).then(
      ({ data }) =>
        () =>
          add.current(data),
      (error: unknown) => () => {
        if (!(error instanceof ApiError) || error.status !== 404) toast.error(errorMessage(error))
        else if (unknown.current) unknown.current(barcode)
        else setProblem(`${t('scan.notFound')}: ${barcode}`)
      },
    )
    queue.current = queue.current
      .then(() => answer)
      .then((apply) => {
        if (mounted.current) apply()
      })
      // A parent that throws must not stop the scans after it.
      .catch((error: unknown) => void toast.error(errorMessage(error)))
      .finally(() => setPending((count) => count - 1))
  }

  return { add, mounted, pending, lookUp }
}
