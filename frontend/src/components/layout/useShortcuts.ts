import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'

import { canAny, useAuth } from '@/lib/session'

import { screenOf } from './useScreens'
import { CHORD_WINDOW, GO_TO, layerOpen, SHORTCUTS_EVENT, typing } from './shortcuts'

type Handlers = { onPalette: () => void; onHelp: () => void }

/**
 * The app's keys: Ctrl/⌘+K the palette, `?` this list, `g` + letter a screen, `/` the list's search, `n` the page's
 * add button. Esc is left to whatever is open.
 */
export function useShortcuts({ onPalette, onHelp }: Handlers) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const chordAt = useRef(0)
  const latest = useRef({ onPalette, onHelp, navigate, can })
  useEffect(() => {
    latest.current = { onPalette, onHelp, navigate, can }
  })

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const { onPalette, onHelp, navigate, can } = latest.current
      const isK = event.code === 'KeyK' || event.key.toLowerCase() === 'k'
      if (isK && (event.ctrlKey || event.metaKey) && !event.altKey) {
        event.preventDefault()
        onPalette()
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
      if (typing(event) || layerOpen()) return

      // `?` by its character (also the Arabic ؟) or by the physical key with Shift.
      if (event.key === '?' || event.key === '؟' || (event.code === 'Slash' && event.shiftKey)) {
        event.preventDefault()
        onHelp()
        return
      }
      if (event.shiftKey) return

      if (Date.now() - chordAt.current < CHORD_WINDOW && GO_TO[event.code]) {
        chordAt.current = 0
        const target = GO_TO[event.code]!
        const screen = screenOf(target.path)
        if (screen && (screen.permission === null || canAny(can, screen.permission))) {
          event.preventDefault()
          void navigate(target.path)
        }
        return
      }
      chordAt.current = 0

      if (event.code === 'KeyG') {
        chordAt.current = Date.now()
      } else if (event.code === 'Slash' || event.key === '/') {
        const search = document.querySelector<HTMLInputElement>('main input[type="search"]')
        if (search) {
          event.preventDefault()
          search.focus()
          search.select()
        }
      } else if (event.code === 'KeyN') {
        const add = document.querySelector<HTMLButtonElement>('main [data-new-item]')
        if (add && !add.disabled && add.getAttribute('aria-disabled') !== 'true') {
          event.preventDefault()
          add.click()
        }
      }
    }
    const onAsk = () => latest.current.onHelp()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener(SHORTCUTS_EVENT, onAsk)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener(SHORTCUTS_EVENT, onAsk)
    }
  }, [])
}
