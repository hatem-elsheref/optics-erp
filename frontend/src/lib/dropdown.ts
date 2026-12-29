/**
 * Headless UI's dropdown panels (Select, Combobox) are portalled to the end of <body>, outside any open Radix dialog
 * or sheet. These helpers let the two live together:
 *
 * - A modal dialog switches pointer events off outside itself: panels opt back in (`pointer-events-auto`).
 * - It treats a press outside as "close": `ignoreDropdownPanel` on `onInteractOutside`.
 * - It closes on Escape (or a press outside) before the panel does: `keepOpenForPanel` ignores a close asked while
 *   a panel is open, so Escape closes the panel first and the dialog on the next press. Radix also prevents the
 *   Escape event, and Headless UI skips its handler for a prevented event, so while a panel is open the bridge below
 *   keeps an Escape from being prevented.
 * - It pulls the focus back when it leaves: the focus bridge below hides a move into a panel from it.
 * - It cancels wheel and touch scrolling outside: `keepScrollInPanel` on the panel.
 * - It hides everything else on <body> from screen readers when it opens (`aria-hidden`), including Headless UI's
 *   portal root if a panel was opened before (a picker that opens a sheet): the bridge below takes that mark off the
 *   portal root, which only ever holds the panel in use.
 */
export const PANEL_ATTR = 'data-floating-panel'
const PORTAL_ROOT = 'headlessui-portal-root'

const inPanel = (node: EventTarget | null) => node instanceof Element && node.closest(`[${PANEL_ATTR}]`) !== null
export const panelOpen = () => document.querySelector(`[${PANEL_ATTR}]`) !== null

export function ignoreDropdownPanel(event: { target: EventTarget | null; preventDefault: () => void }) {
  if (inPanel(event.target)) event.preventDefault()
}

/** Wraps a dialog's `onOpenChange`: a close asked while a dropdown panel is open is the panel's, not the dialog's. */
export const keepOpenForPanel =
  (onOpenChange?: (open: boolean) => void) =>
  (open: boolean): void => {
    if (!open && panelOpen()) return
    onOpenChange?.(open)
  }

export const keepScrollInPanel = {
  onWheel: (event: { stopPropagation: () => void }) => event.stopPropagation(),
  onTouchMove: (event: { stopPropagation: () => void }) => event.stopPropagation(),
}

let bridged = false

/**
 * Radix's focus trap listens on `document` and sends the focus back whenever it moves outside the dialog. A move into
 * a dropdown panel is stopped on <body>, after React (which listens on the root and portal containers) has seen it,
 * and before the trap does. Installed once, by the dropdown primitives.
 */
export function bridgeFocusToPanels() {
  if (bridged || typeof document === 'undefined') return
  bridged = true
  const stop = (event: FocusEvent) => {
    const into = event.type === 'focusin' ? event.target : event.relatedTarget
    if (inPanel(into)) event.stopPropagation()
  }
  new MutationObserver(() => {
    const root = document.getElementById(PORTAL_ROOT)
    if (root?.hasAttribute('aria-hidden')) root.removeAttribute('aria-hidden')
  }).observe(document.body, { subtree: true, attributeFilter: ['aria-hidden'] })
  document.body.addEventListener('focusin', stop)
  document.body.addEventListener('focusout', stop)
  // Before Radix's capture listener on `document`: this Escape belongs to the open panel.
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && panelOpen()) Object.defineProperty(event, 'preventDefault', { value: () => {} })
    },
    true,
  )
}
