import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'

import { dayPart, firstName } from '../../greeting'
import type { Facts } from '../../shared/facts'
import { SayPhrase } from '../../shared/Say'
import { timelineClauses } from '../../shared/sentences'

/** "Good morning, Mona — 20 events in the shop today, 4 failed sign-ins to review, and 14 days left in the trial." */
export function TimelineHeadline({ facts }: { facts: Facts }) {
  const { t } = useTranslation()
  const { me } = useAuth()
  const clauses = timelineClauses(facts)
  return (
    <h1 className="max-w-5xl text-2xl leading-normal font-extrabold tracking-tight text-balance sm:text-3xl sm:leading-[1.6]">
      {t(`home.greeting.${dayPart()}`, { name: firstName(me.name) })}
      {' — '}
      {clauses.map((clause, index) => (
        <Fragment key={clause.key}>
          {index > 0 && (index === clauses.length - 1 ? t('home.timeline.and') : t('home.timeline.sep'))}
          <SayPhrase phrase={clause} />
        </Fragment>
      ))}
      {t('home.timeline.end')}
    </h1>
  )
}
