import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { errorMessage } from '@/api/errors'
import { ApiError } from '@/api/http'
import { normaliseScan } from '@/lib/barcode'
import { useActiveBranch } from '@/lib/useActiveBranch'
import { lookupBarcode } from '@/lib/variants'

import { productPath } from './format'

/**
 * A scanned (or typed) barcode followed by Enter opens its product. Anything else, and an unknown code, stays a plain
 * search. Only the latest scan counts, and nothing happens once the screen is left.
 */
export function useScanToOpen() {
  const navigate = useNavigate()
  const branchId = useActiveBranch()
  const latest = useRef('')
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  return async (text: string) => {
    const barcode = normaliseScan(text)
    latest.current = barcode ?? ''
    if (barcode === null) return
    try {
      const { data } = await lookupBarcode(barcode, branchId)
      if (mounted.current && latest.current === barcode) void navigate(productPath(data.product))
    } catch (error) {
      if (!mounted.current || (error instanceof ApiError && error.status === 404)) return
      toast.error(errorMessage(error))
    }
  }
}
