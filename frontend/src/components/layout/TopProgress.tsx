import { useIsMutating } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'

import { Loader } from '@/components/Loader'
import { EASE_OUT } from '@/lib/motion'
import { usePendingWork, useProgressWhileMounted } from '@/lib/progress'

/** Shown only for work that lasts: quick saves and instant screens never flash it. */
const SHOW_AFTER = 150

/**
 * A thin accent line at the very top while a screen loads or a save is on its way. It creeps towards the end, then
 * fills and fades when the work is done. It says nothing to screen readers: the busy button and the loader do.
 */
export function TopProgress() {
  const busy = useIsMutating() + usePendingWork() > 0
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!busy) {
      const timer = window.setTimeout(() => setShown(false), 0)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => setShown(true), SHOW_AFTER)
    return () => window.clearTimeout(timer)
  }, [busy])

  return (
    <AnimatePresence>
      {shown && (
        <motion.div
          aria-hidden
          data-testid="top-progress"
          className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5 origin-left bg-primary shadow-[0_0_8px_var(--primary)] rtl:origin-right print:hidden"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 0.85, transition: { duration: 8, ease: [0.1, 0.6, 0.2, 1] } }}
          exit={{
            scaleX: 1,
            opacity: 0,
            transition: { scaleX: { duration: 0.2, ease: EASE_OUT }, opacity: { delay: 0.15, duration: 0.2 } },
          }}
        />
      )}
    </AnimatePresence>
  )
}

/** The Suspense fallback of a screen: the loader in the page, the line at the top. */
export function ScreenLoading() {
  useProgressWhileMounted()
  return <Loader size="sm" />
}
