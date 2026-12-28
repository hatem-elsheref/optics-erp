/** Centres a mark on its point whichever way the page reads. */
export const centre = 'ltr:-translate-x-1/2 rtl:translate-x-1/2'

/** A point on the axis (0–1) from the reading side. */
export const at = (pos: number) => ({ insetInlineStart: `${pos * 100}%` })
