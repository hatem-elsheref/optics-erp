import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useFormContext } from 'react-hook-form'

import { brandsKey, brandsQuery, type Brand } from '@/lib/brands'

import type { ProductFormValues } from './schema'

/**
 * When the person changes the kind, a chosen brand that is not for the new kind is taken off, once that kind's brands
 * are read. Gives the name of the brand taken off (for a note under the field) and a way to put the note away. The
 * kind the form opened with never clears anything: a product keeps its brand until its brand or kind changes.
 */
export function useBrandFollowsKind() {
  const client = useQueryClient()
  const { watch, getValues, setValue } = useFormContext<ProductFormValues>()
  const [cleared, setCleared] = useState<string | null>(null)

  useEffect(() => {
    const subscription = watch((values, { name }) => {
      const kind = values.kind
      if (name !== 'kind' || !kind) return
      const id = getValues('brand_id')
      if (id === '') return setCleared(null)
      // Its name, from any brand list already read (the old kind's has it).
      const known = client.getQueriesData<Brand[]>({ queryKey: brandsKey() }).flatMap(([, list]) => list ?? [])
      const label = known.find((brand) => brand.id === id)?.name ?? ''
      client
        .fetchQuery(brandsQuery(kind))
        .then((brands) => {
          // Another change came first: that one decides.
          if (getValues('kind') !== kind || getValues('brand_id') !== id) return
          if (brands.some((brand) => brand.id === id)) return setCleared(null)
          setValue('brand_id', '', { shouldDirty: true })
          setCleared(label)
        })
        // Not read (offline): the brand stays, and the server refuses it on save if it is not for the kind.
        .catch(() => undefined)
    })
    return () => subscription.unsubscribe()
  }, [client, watch, getValues, setValue])

  return { cleared, dismiss: () => setCleared(null) }
}
