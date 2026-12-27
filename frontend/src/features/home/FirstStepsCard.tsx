import { ArrowLeftIcon, CheckIcon, XIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Hint } from '@/components/ui/tooltip'
import { useAppearance } from '@/lib/appearance'
import { appear } from '@/lib/motion'
import { ONBOARDING_DISMISSED, ROLES_REVIEWED } from '@/lib/onboarding'
import { useAuth } from '@/lib/session'
import { useStoredFlag } from '@/lib/storedFlag'
import { cn } from '@/lib/utils'

import type { Dashboard } from './api'
import { onboardingSteps } from './firstSteps'

/**
 * "First steps" on Home: a few things a new shop usually does, ticked from what the shop really has. It can be put
 * away for good, and goes by itself once every step is done.
 */
export function FirstStepsCard({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const appearance = useAppearance()
  const [rolesReviewed] = useStoredFlag(ROLES_REVIEWED)
  const [dismissed, dismiss] = useStoredFlag(ONBOARDING_DISMISSED)
  const steps = onboardingSteps({ data, can, appearance, rolesReviewed })
  const done = steps.filter((step) => step.done).length

  if (dismissed || done === steps.length) return null

  return (
    <motion.section
      {...appear}
      aria-labelledby="onboarding-title"
      className="relative flex flex-col gap-4 rounded-2xl border bg-card p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="onboarding-title" className="text-base font-bold">
            {t('onboarding.title')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('onboarding.progress', { done, total: steps.length })}</p>
        </div>
        <Hint label={t('onboarding.dismiss')}>
          <Button variant="ghost" size="icon-sm" aria-label={t('onboarding.dismiss')} onClick={() => dismiss(true)}>
            <XIcon aria-hidden />
          </Button>
        </Hint>
      </div>
      <span aria-hidden className="flex h-1.5 overflow-hidden rounded-full bg-muted">
        <span
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${(done / steps.length) * 100}%` }}
        />
      </span>
      <ol className="grid gap-2 sm:grid-cols-2">
        {steps.map((step) => (
          <li key={step.id}>
            <Link
              to={step.to}
              aria-label={`${t(`onboarding.steps.${step.id}`)}${step.done ? ` (${t('onboarding.done')})` : ''}`}
              className={cn(
                'group flex min-h-14 items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors hover:bg-muted/60',
                step.done && 'border-transparent bg-muted/40',
              )}
            >
              <span
                className={cn(
                  'grid size-6 shrink-0 place-items-center rounded-full border transition-colors',
                  step.done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40',
                )}
              >
                {step.done && <CheckIcon aria-hidden className="size-3.5" strokeWidth={3} />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn('text-sm font-medium', step.done && 'text-muted-foreground line-through')}>
                  {t(`onboarding.steps.${step.id}`)}
                </span>
                <span className="text-xs text-muted-foreground">{t(`onboarding.hints.${step.id}`)}</span>
              </span>
              {!step.done && (
                <ArrowLeftIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-0.5 ltr:rotate-180 ltr:group-hover:translate-x-0.5"
                />
              )}
            </Link>
          </li>
        ))}
      </ol>
    </motion.section>
  )
}
