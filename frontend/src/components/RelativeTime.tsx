import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Hint } from '@/components/ui/tooltip'
import { ago, occurredAtCairo } from '@/lib/time'
import { cn } from '@/lib/utils'

/** Re-renders every minute, so "2 minutes ago" keeps up while the screen stays open. */
function useMinuteTick() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setTick((tick) => tick + 1), 60_000)
    return () => window.clearInterval(timer)
  }, [])
}

/** "5 minutes ago", with the exact Cairo time in a tooltip on hover and focus (and in `title` for touch). */
export function RelativeTime({ at, className }: { at: string; className?: string }) {
  const { i18n } = useTranslation()
  useMinuteTick()
  const exact = occurredAtCairo(at, i18n.language)
  return (
    <Hint label={<span className="tabular-nums">{exact}</span>}>
      <time dateTime={at} title={exact} tabIndex={-1} className={cn('whitespace-nowrap tabular-nums', className)}>
        {ago(at, i18n.language)}
      </time>
    </Hint>
  )
}
