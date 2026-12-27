import { useEffect, useRef, useState } from 'react'

import { setAppearance, useAppearance } from '@/lib/appearance'
import { cn } from '@/lib/utils'

import { Sidebar } from './Sidebar'

/** How long the pointer rests on the rail before it opens: passing over it on the way somewhere does nothing. */
const OPEN_DELAY = 120

/**
 * The sidebar on `lg`+, in the width chosen in Settings: normal (256px), rail (72px), or a rail that opens over the
 * page while the pointer or the keyboard is in it (the page does not move). The fold button switches normal and rail.
 */
export function DesktopSidebar() {
  const { sideMode } = useAppearance()
  const hover = sideMode === 'hover'
  const [peek, setPeek] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const open = (delay: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPeek(true), delay)
  }
  const close = () => {
    window.clearTimeout(timer.current)
    setPeek(false)
  }

  const peeking = hover && peek
  const collapsed = sideMode === 'rail' || (hover && !peeking)
  const toggle = () => setAppearance({ sideMode: sideMode === 'normal' ? 'rail' : 'normal' })

  return (
    <aside
      data-side-mode={sideMode}
      className={cn(
        'sticky top-0 z-30 h-dvh shrink-0 transition-[width] duration-200 ease-out print:hidden',
        sideMode === 'normal' ? 'w-64' : 'w-[72px]',
      )}
    >
      <div
        onMouseEnter={hover ? () => open(OPEN_DELAY) : undefined}
        onMouseLeave={hover ? close : undefined}
        onFocus={hover ? () => open(0) : undefined}
        onBlur={
          hover
            ? (event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close()
              }
            : undefined
        }
        className={cn(
          'absolute inset-y-0 start-0 overflow-hidden border-e bg-sidebar transition-[width,box-shadow] duration-200 ease-out',
          collapsed ? 'w-[72px]' : 'w-64',
          peeking && 'shadow-[var(--shadow-dialog)]',
        )}
      >
        <div className="h-full w-full">
          <Sidebar collapsed={collapsed} pinned={sideMode === 'normal'} onToggleCollapsed={toggle} />
        </div>
      </div>
    </aside>
  )
}
