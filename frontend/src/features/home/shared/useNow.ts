import { useEffect, useState } from 'react'

/** The time now, moved on every minute, for what is drawn against "now" (the timeline's line). */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}
