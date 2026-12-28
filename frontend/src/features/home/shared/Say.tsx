import { ArrowLeftIcon } from 'lucide-react'
import { Fragment } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { cn } from '@/lib/utils'

import type { Line, Phrase } from './sentences'

/** The marks a template may use: a name or figure, a warning, the figure that matters. */
const MARKS = {
  b: <b className="font-bold text-foreground" />,
  w: <b className="font-bold text-warning" />,
  a: <b className="font-bold text-primary" />,
}

/** One template with its values, its marks drawn. */
export function SayPhrase({ phrase }: { phrase: Phrase }) {
  const { t } = useTranslation()
  return (
    <Trans
      t={t}
      i18nKey={phrase.key as never}
      values={phrase.values}
      count={typeof phrase.values?.count === 'number' ? phrase.values.count : undefined}
      components={MARKS}
    />
  )
}

/** A sentence's link, read as part of it: "review the attempts ←". */
export function SayLink({ to, label, className }: { to: string; label: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center gap-1 rounded font-bold text-primary underline decoration-primary/40 decoration-2 underline-offset-[6px] outline-none hover:decoration-primary',
        className,
      )}
    >
      {t(label as never)}
      <ArrowLeftIcon aria-hidden className="size-3.5 ltr:rotate-180" />
    </Link>
  )
}

/** A whole line: its phrases one after the other, then its link. */
export function Say({ line, withLink = true }: { line: Line; withLink?: boolean }) {
  return (
    <>
      {line.phrases.map((phrase, index) => (
        <Fragment key={phrase.key}>
          {index > 0 && ' '}
          <SayPhrase phrase={phrase} />
        </Fragment>
      ))}
      {withLink && line.link && (
        <>
          {' '}
          <SayLink {...line.link} />
        </>
      )}
    </>
  )
}
