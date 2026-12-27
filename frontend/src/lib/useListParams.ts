import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

/**
 * A list's search, filters and sort, kept in the URL so they survive a reload and the back button. `names` are the
 * parameters the screen owns; others in the URL are left alone. Empty means not set. Changes replace the history
 * entry, so typing does not fill the back button.
 */
export function useListParams<Name extends string>(names: readonly Name[]) {
  const [params, setParams] = useSearchParams()
  // One string of the screen's own parameters: the values are rebuilt only when it changes.
  const key = JSON.stringify(names.map((name) => [name, params.get(name) ?? '']))
  const values = useMemo(() => Object.fromEntries(JSON.parse(key) as [Name, string][]) as Record<Name, string>, [key])

  const update = useCallback(
    (changes: Partial<Record<Name, string>>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [name, value] of Object.entries(changes) as [Name, string | undefined][]) {
            if (value) next.set(name, value)
            else next.delete(name)
          }
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  const clear = useCallback(
    (keep: readonly Name[] = []) =>
      update(
        Object.fromEntries(
          Object.keys(values)
            .filter((name) => !keep.includes(name as Name))
            .map((name) => [name, '']),
        ) as Partial<Record<Name, string>>,
      ),
    [update, values],
  )

  /** Only the set ones, as a request takes them. */
  const sent = useMemo(
    () =>
      Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '')) as Partial<Record<Name, string>>,
    [values],
  )

  return { values, sent, update, clear }
}

/** `name` ↔ `-name`: a header click turns a column's order around, or starts it ascending. */
export function nextSort(current: string, field: string, fallback: string): string {
  const active = current || fallback
  if (active === field) return `-${field}`
  if (active === `-${field}`) return field
  return field
}
