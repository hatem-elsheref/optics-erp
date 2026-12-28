import { useEffect, type RefObject } from 'react'
import { useBlocker } from 'react-router'

import { DiscardDialog } from '@/components/DiscardDialog'

/**
 * A full-page form's unsaved-changes guard: moving to another page in the app asks first (`DiscardDialog`), closing or
 * reloading the tab gets the browser's own warning. `saved` lets the navigation after a save through.
 */
export function LeaveGuard({ when, saved }: { when: boolean; saved: RefObject<boolean> }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => when && !saved.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!when) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [when])

  if (blocker.state !== 'blocked') return null
  return <DiscardDialog onKeep={() => blocker.reset()} onDiscard={() => blocker.proceed()} />
}
