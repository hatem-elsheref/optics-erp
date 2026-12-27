import { CheckIcon, LogInIcon, RotateCwIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { clockOf } from '@/lib/countdown'

type Props = {
  login: string
  /** Seconds until another request may be sent. */
  resendIn: number
  resending: boolean
  onResend: () => void
  onOther: () => void
}

const STEPS = ['forgot.step1', 'forgot.step2', 'forgot.step3'] as const

/**
 * The request went out. The same words whether the account exists or not; what happens next, step by step; back to
 * sign-in, or ask again once the wait is over.
 */
export function ForgotSent({ login, resendIn, resending, onResend, onOther }: Props) {
  const { t } = useTranslation()
  const heading = useRef<HTMLHeadingElement>(null)

  // Said to screen readers as the new page it is.
  useEffect(() => heading.current?.focus(), [])

  return (
    <div>
      <span className="mb-5 grid size-12 place-items-center rounded-2xl bg-success/12 text-success">
        <CheckIcon aria-hidden className="size-6" strokeWidth={2.25} />
      </span>
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-extrabold tracking-tight outline-none sm:text-3xl">
        {t('forgot.sentTitle')}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('forgot.sentBody')}</p>
      <p className="mt-3 inline-flex max-w-full rounded-lg border bg-card px-2.5 py-1 text-sm font-medium">
        <span dir="ltr" className="truncate">
          {login}
        </span>
      </p>

      <h2 className="mt-8 text-sm font-bold">{t('forgot.nextTitle')}</h2>
      <ol className="mt-3 flex flex-col gap-3">
        {STEPS.map((step, index) => (
          <li key={step} className="flex items-start gap-3 text-sm leading-relaxed">
            <span
              aria-hidden
              className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/12 text-xs font-bold text-primary tabular-nums"
            >
              {index + 1}
            </span>
            <span className="pt-0.5">{t(step)}</span>
          </li>
        ))}
      </ol>

      <div className="mt-8 flex flex-col gap-2.5">
        <Button asChild size="lg" className="h-11 w-full">
          <Link to="/login">
            <LogInIcon aria-hidden className="rtl:rotate-180" />
            {t('forgot.back')}
          </Link>
        </Button>
        <Button
          variant="outline"
          className="w-full"
          aria-disabled={resendIn > 0 || resending || undefined}
          loading={resending}
          onClick={() => resendIn > 0 || resending || onResend()}
        >
          {resending ? null : <RotateCwIcon aria-hidden />}
          {resendIn > 0 ? (
            <>
              {t('forgot.resendIn')}{' '}
              <span className="tabular-nums" dir="ltr">
                {clockOf(resendIn)}
              </span>
            </>
          ) : (
            t('forgot.resend')
          )}
        </Button>
        <button
          type="button"
          onClick={onOther}
          className="mt-1 self-center rounded text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {t('forgot.other')}
        </button>
      </div>
    </div>
  )
}
