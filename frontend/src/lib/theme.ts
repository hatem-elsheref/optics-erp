/**
 * Dark or light. Dark is the default; light is `.light` on <html>, which swaps every colour token at once.
 * The class is the source of truth: index.html sets it from storage before the first paint, so there is no flash.
 */
import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'

/** Read by the inline script in index.html too: keep the two in step. */
export const THEME_KEY = 'optics.theme'

const listeners = new Set<() => void>()

export const getTheme = (): Theme => (document.documentElement.classList.contains('light') ? 'light' : 'dark')

export function setTheme(theme: Theme): void {
  document.documentElement.classList.toggle('light', theme === 'light')
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* refused storage: the choice lasts as long as the tab */
  }
  listeners.forEach((listener) => listener())
}

export const toggleTheme = () => setTheme(getTheme() === 'light' ? 'dark' : 'light')

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useTheme = (): Theme => useSyncExternalStore(subscribe, getTheme)
