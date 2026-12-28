import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { appear } from '@/lib/motion'
import { cairoClock, cairoDay } from '@/lib/time'

import type { Dashboard } from '../../api'
import { dayPart } from '../../greeting'
import { SayPhrase } from '../../shared/Say'
import { CLEAR_LINE, happenedLines, headlinePhrases, leadPhrases, needLines } from '../../shared/sentences'
import { useNow } from '../../shared/useNow'
import { useFacts } from '../../shared/useSayContext'
import { HappenedParagraph, NeedsList } from './BriefLines'

function Section({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  const id = `brief-section-${index}`
  return (
    <motion.section {...appear} transition={{ ...appear.transition, delay: 0.05 * index }} aria-labelledby={id}>
      <h2 id={id} className="flex items-baseline gap-3 border-b pb-3 text-sm font-bold">
        <span aria-hidden className="text-xs font-medium text-muted-foreground tabular-nums">
          {String(index).padStart(2, '0')}
        </span>
        {title}
      </h2>
      {children}
    </motion.section>
  )
}

/**
 * The brief as an article: a kicker with today and the time, the headline, a lead, then "what needs you" and "what
 * happened" written as sentences from the data. `aside` sits beside the kicker (the layout switch).
 */
export function BriefArticle({ data, aside }: { data: Dashboard; aside?: ReactNode }) {
  const { t, i18n } = useTranslation()
  const { facts, context } = useFacts(data)
  const needs = needLines(facts, context)
  const happened = happenedLines(facts, context)
  const lead = leadPhrases(facts, context)
  const now = new Date(useNow()).toISOString()

  return (
    <article className="flex max-w-[44rem] flex-col gap-8">
      <header className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <span className="text-sm font-bold text-primary">{t('home.brief.kicker')}</span>
          <span aria-hidden className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground tabular-nums">
            {cairoDay(i18n.language, now, true)} · {cairoClock(now, i18n.language)}
          </span>
          {aside}
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          {headlinePhrases(facts, needs, dayPart()).map((phrase) => (
            <SayPhrase key={phrase.key} phrase={phrase} />
          ))}
        </h1>
        {lead.length > 0 && (
          <p className="text-lg leading-loose text-muted-foreground">
            {lead.map((phrase, index) => (
              <span key={phrase.key}>
                {index > 0 && ' '}
                <SayPhrase phrase={phrase} />
              </span>
            ))}
          </p>
        )}
      </header>
      <Section index={1} title={t('home.brief.needs')}>
        <NeedsList lines={needs.length > 0 ? needs : [CLEAR_LINE]} />
      </Section>
      {happened.length > 0 && (
        <Section index={2} title={t('home.brief.happened')}>
          <HappenedParagraph lines={happened} />
        </Section>
      )}
    </article>
  )
}
