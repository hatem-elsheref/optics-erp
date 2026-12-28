import { motion } from 'motion/react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { rowEnter } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { Say, SayLink } from '../../shared/Say'
import type { Line } from '../../shared/sentences'

const DOT: Record<NonNullable<Line['tone']>, string> = {
  warning: 'bg-warning ring-4 ring-warning/15',
  neutral: 'bg-muted-foreground/60',
  success: 'bg-success ring-4 ring-success/15',
}

/** "What needs you": one sentence per item, its fix at the end, a dot that says how pressing it is. */
export function NeedsList({ lines }: { lines: Line[] }) {
  const { t } = useTranslation()
  return (
    <ul aria-label={t('home.brief.needs')} className="divide-y">
      {lines.map((line, index) => (
        <motion.li key={line.id} {...rowEnter(index)} className="flex gap-4 py-4 text-base leading-loose">
          <span aria-hidden className={cn('mt-3 size-2 shrink-0 rounded-full', DOT[line.tone ?? 'neutral'])} />
          <p className="min-w-0 flex-1">
            <Say line={line} />
          </p>
        </motion.li>
      ))}
    </ul>
  )
}

/** "What happened": the day's sentences as one paragraph, the way to the log at its end. */
export function HappenedParagraph({ lines }: { lines: Line[] }) {
  const link = lines.find((line) => line.link)?.link
  return (
    <p className="py-4 text-base leading-loose text-foreground/90">
      {lines.map((line, index) => (
        <Fragment key={line.id}>
          {index > 0 && ' '}
          <Say line={line} withLink={false} />
        </Fragment>
      ))}
      {link && (
        <>
          {' '}
          <SayLink {...link} />
        </>
      )}
    </p>
  )
}
