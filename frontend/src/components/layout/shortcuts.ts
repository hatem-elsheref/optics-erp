import { screens } from './screens'

/**
 * The keyboard shortcuts, by physical key (`event.code`) so they work on the Arabic layout too. `g` then a letter
 * goes to a screen (only one this person may open); the rest act on the page in front.
 */
export const GO_TO: Record<
  string,
  { key: string; path: string; label: (typeof screens)[keyof typeof screens]['label'] }
> = {
  KeyH: { key: 'H', path: screens.home.path, label: screens.home.label },
  KeyC: { key: 'C', path: screens.customers.path, label: screens.customers.label },
  KeyU: { key: 'U', path: screens.users.path, label: screens.users.label },
  KeyB: { key: 'B', path: screens.branches.path, label: screens.branches.label },
  KeyA: { key: 'A', path: screens.audit.path, label: screens.audit.label },
  KeyS: { key: 'S', path: screens.settings.path, label: screens.settings.label },
}

/** The `g` chord for a path, to show beside it in menus ("G U"). */
export const chordFor = (path: string) => Object.values(GO_TO).find((entry) => entry.path === path)?.key

/** How long after `g` the second key still counts. */
export const CHORD_WINDOW = 1200

/** Typing in a field, or holding a modifier, is never a shortcut. */
export function typing(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null
  if (!target) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type
    return !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(type)
  }
  return target.getAttribute('role') === 'combobox'
}

/** A dialog, sheet or menu is in front: the page's shortcuts wait. */
export const layerOpen = () =>
  document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [data-floating-panel]') !== null

/** Opens the shortcuts list from anywhere (the account menu); the shell listens. */
export const SHORTCUTS_EVENT = 'optics:shortcuts'
export const openShortcuts = () => window.dispatchEvent(new Event(SHORTCUTS_EVENT))
