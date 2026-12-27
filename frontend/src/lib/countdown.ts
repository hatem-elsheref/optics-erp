import { useCallback, useEffect, useState } from 'react'

/** "0:45", "2:05": minutes and seconds, the way a wait is said on screen. */
export const clockOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.max(0, seconds % 60)).padStart(2, '0')}`

/**
 * A wait that counts down every second (a 429's Retry-After, a resend cooldown). `start(seconds)` begins it; `left`
 * is 0 when there is nothing to wait for. Kept as an end time, so a slow tab still ends on time.
 */
export function useCountdown() {
  const [until, setUntil] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (until === null) return
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= until) setUntil(null)
    }, 250)
    return () => window.clearInterval(timer)
  }, [until])

  const start = useCallback((seconds: number) => {
    const current = Date.now()
    setNow(current)
    setUntil(current + seconds * 1000)
  }, [])

  const left = until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000))
  return { left, start }
}
