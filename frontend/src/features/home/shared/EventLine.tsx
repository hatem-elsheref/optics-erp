import { useTranslation } from 'react-i18next'

import { eventName } from '@/lib/audit'
import { cn } from '@/lib/utils'

import type { DayEvent } from '../api'
import { laneOf, type LaneId } from './lanes'
import { actorName } from './sentences'
import { useSayContext } from './useSayContext'

/** The colour of each lane's mark: sign-ins in the accent (hollow for anything else under auth), failed in warning, admin quiet. */
const LANE_DOT: Record<LaneId, string> = {
  auth: 'bg-primary',
  failed: 'bg-warning',
  admin: 'bg-muted-foreground',
}

export function EventDot({ event, className }: { event: string; className?: string }) {
  const lane = laneOf(event)
  const hollow = lane === 'auth' && event !== 'auth.login'
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block size-2 shrink-0 rounded-full',
        hollow ? 'border-[1.5px] border-primary' : LANE_DOT[lane],
        className,
      )}
    />
  )
}

/** "Mona · Sign-in": who, then what. */
export function EventText({ event }: { event: DayEvent }) {
  const { t } = useTranslation()
  const who = actorName(event, useSayContext())
  return (
    <span className="truncate">
      {who && (
        <>
          <bdi className="font-bold text-foreground">{who}</bdi>
          {' · '}
        </>
      )}
      {eventName(t, event.event)}
    </span>
  )
}
