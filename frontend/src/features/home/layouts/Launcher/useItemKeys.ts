import { useEffect, useRef } from 'react'

import { CHORD_WINDOW, layerOpen, typing } from '@/components/layout/shortcuts'

import type { LauncherItem } from './useLauncherItems'

/**
 * The launcher's single keys (N, B, R, L) while no field has the focus and nothing is open. A key right after `g`
 * belongs to the app's "go to" chord, not to the launcher.
 */
export function useItemKeys(items: LauncherItem[]) {
  const latest = useRef(items)
  useEffect(() => {
    latest.current = items
  })
  useEffect(() => {
    let chordAt = 0
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.defaultPrevented) return
      if (typing(event) || layerOpen()) return
      if (event.code === 'KeyG') {
        chordAt = Date.now()
        return
      }
      if (Date.now() - chordAt < CHORD_WINDOW) {
        chordAt = 0
        return
      }
      const item = latest.current.find((candidate) => candidate.key?.code === event.code)
      if (!item) return
      event.preventDefault()
      item.run()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
