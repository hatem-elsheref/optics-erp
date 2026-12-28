/**
 * Which variants `/labels` prints and how many of each, kept for this tab: a big lens grid's ids do not fit in an
 * address that reloads.
 */
const KEY = 'optics.labels.selection'

export type LabelSelection = { ids: string[]; qty: number[] }

/** Keeps the selection and says where to print it: in the address only where the browser will not keep it. */
export function labelsPath(selection: LabelSelection): string {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(selection))
    return '/labels'
  } catch {
    return `/labels?${new URLSearchParams({ variants: selection.ids.join(','), qty: selection.qty.join(',') })}`
  }
}

/** The kept selection; empty when there is none that can be read. */
export function keptSelection(): LabelSelection {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? '') as Partial<LabelSelection> | null
    if (kept && Array.isArray(kept.ids) && Array.isArray(kept.qty)) return { ids: kept.ids, qty: kept.qty }
  } catch {
    // Nothing kept, or not ours.
  }
  return { ids: [], qty: [] }
}
