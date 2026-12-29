import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'

/** A step of the trail between the screen and the page: shown as a link. */
export type Crumb = { label: string; to: string }

type PageTitle = { path: string; title: string; parents: readonly Crumb[] }

let current: PageTitle | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

const UNIT = '\u001f'
const RECORD = '\u001e'
const stepsOf = (key: string): Crumb[] =>
  key === ''
    ? []
    : key.split(RECORD).map((step) => {
        const [to = '', label = ''] = step.split(UNIT)
        return { to, label }
      })

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * A detail or child page names itself for the breadcrumb (a supplier's name, a receipt's number, "New receipt"), with
 * any steps between its screen and itself. `undefined` while the record loads: the trail ends at the screen. Cleared
 * when the page goes, and only shown on the path it was set on, so a page never lends its title to the next one.
 */
export function usePageTitle(title: string | undefined, parents: readonly Crumb[] = []) {
  const { pathname } = useLocation()
  // A new array with the same steps is the same trail: the effect follows this key and reads the steps back from it.
  const parentsKey = parents.map(({ label, to }) => `${to}${UNIT}${label}`).join(RECORD)

  useEffect(() => {
    if (title === undefined || title === '') return
    const mine: PageTitle = { path: pathname, title, parents: stepsOf(parentsKey) }
    current = mine
    emit()
    return () => {
      if (current !== mine) return
      current = null
      emit()
    }
  }, [title, parentsKey, pathname])
}

/** The title the page on `pathname` gave itself, if any. */
export function usePageTitleOf(pathname: string): PageTitle | null {
  const title = useSyncExternalStore(subscribe, () => current)
  return title?.path === pathname ? title : null
}
