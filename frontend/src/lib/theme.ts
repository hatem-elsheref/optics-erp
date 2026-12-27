/**
 * Dark or light, as shown now. Dark is the default; light is `.light` on <html>, which swaps every colour token at
 * once. The choice (dark, light or system) is part of the look in `@/lib/appearance`; this is the quick toggle.
 */
import { useSyncExternalStore } from 'react'

import { setAppearance, subscribeAppearance } from './appearance'

export type Theme = 'dark' | 'light'

export const getTheme = (): Theme => (document.documentElement.classList.contains('light') ? 'light' : 'dark')

/** An explicit choice: leaves "system" behind. */
export const setTheme = (theme: Theme): void => setAppearance({ mode: theme })

export const toggleTheme = () => setTheme(getTheme() === 'light' ? 'dark' : 'light')

export const useTheme = (): Theme => useSyncExternalStore(subscribeAppearance, getTheme)
