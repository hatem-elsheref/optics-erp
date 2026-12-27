import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { usePageSize } from './pageSize'
import { isPageSize } from './paging'

/**
 * A list's search, filters, sort and page, kept in the URL so they survive a reload and the back button. `names` are
 * the parameters the screen owns; others in the URL are left alone. Empty means not set. Filter changes replace the
 * history entry (typing does not fill the back button) and go back to page 1; a page change is a new entry.
 */
export function useListParams<Name extends string>(names: readonly Name[]) {
  const [params, setParams] = useSearchParams()
  const [savedSize, saveSize] = usePageSize()
  // One string of the screen's own parameters: the values are rebuilt only when it changes.
  const key = JSON.stringify(names.map((name) => [name, params.get(name) ?? '']))
  const values = useMemo(() => Object.fromEntries(JSON.parse(key) as [Name, string][]) as Record<Name, string>, [key])

  const asked = Number(params.get('page'))
  const page = Number.isInteger(asked) && asked > 1 ? asked : 1
  const askedSize = Number(params.get('per_page'))
  const perPage = isPageSize(askedSize) ? askedSize : savedSize

  const update = useCallback(
    (changes: Partial<Record<Name, string>>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [name, value] of Object.entries(changes) as [Name, string | undefined][]) {
            if (value) next.set(name, value)
            else next.delete(name)
          }
          // Other filters mean other pages: start again from the first.
          next.delete('page')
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

  const setPage = useCallback(
    (next: number, { replace = false }: { replace?: boolean } = {}) =>
      setParams(
        (current) => {
          const out = new URLSearchParams(current)
          if (next > 1) out.set('page', String(next))
          else out.delete('page')
          return out
        },
        { replace },
      ),
    [setParams],
  )

  const setPerPage = useCallback(
    (next: number) => {
      if (!isPageSize(next)) return
      saveSize(next)
      setParams(
        (current) => {
          const out = new URLSearchParams(current)
          out.delete('per_page')
          out.delete('page')
          return out
        },
        { replace: true },
      )
    },
    [saveSize, setParams],
  )

  /** Only the set ones, as a request takes them. */
  const sent = useMemo(
    () =>
      Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '')) as Partial<Record<Name, string>>,
    [values],
  )

  /** What the list request takes: the set filters, the page and its size. */
  const request = useMemo(() => ({ ...sent, page: String(page), per_page: String(perPage) }), [sent, page, perPage])

  /** Whether anything but `except` (the sort, by default) narrows the list: what "clear filters" undoes. */
  const isFiltered = (except: readonly Name[] = ['sort' as Name]) =>
    Object.entries(values).some(([name, value]) => value !== '' && !except.includes(name as Name))

  return { values, sent, update, clear, page, perPage, setPage, setPerPage, request, isFiltered }
}

/** `name` ↔ `-name`: a header click turns a column's order around, or starts it ascending. */
export function nextSort(current: string, field: string, fallback: string): string {
  const active = current || fallback
  if (active === field) return `-${field}`
  if (active === `-${field}`) return field
  return field
}
