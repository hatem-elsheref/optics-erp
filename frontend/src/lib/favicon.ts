import { useEffect } from 'react'

import { useAppearance } from '@/lib/appearance'
import { useTheme } from '@/lib/theme'

/** The brand glyph (lucide "glasses") on a rounded tile, in the colours given. */
export function faviconSvg(tile: string, ink: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${tile}"/><g transform="translate(4.5 3.5) scale(.96)" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="15" r="4"/><circle cx="18" cy="15" r="4"/><path d="M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M2.5 13 5 7c.7-1.3 1.4-2 3-2"/><path d="M21.5 13 19 7c-.7-1.3-1.5-2-3-2"/></g></svg>`
}

/** The tab icon takes the theme colour chosen in Settings (and its light/dark shade). */
export function useThemedFavicon() {
  const { theme } = useAppearance()
  const mode = useTheme()
  useEffect(() => {
    const style = getComputedStyle(document.documentElement)
    const tile = style.getPropertyValue('--primary').trim()
    const ink = style.getPropertyValue('--primary-foreground').trim()
    if (!tile || !ink) return
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.type = 'image/svg+xml'
    link.href = `data:image/svg+xml,${encodeURIComponent(faviconSvg(tile, ink))}`
  }, [theme, mode])
}
