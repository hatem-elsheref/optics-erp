import { CheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useAppearance } from '@/lib/appearance'
import { ROLES_REVIEWED } from '@/lib/onboarding'
import { useAuth } from '@/lib/session'
import { useStoredFlag } from '@/lib/storedFlag'
import { cn } from '@/lib/utils'

import type { Dashboard } from '../../api'
import { onboardingSteps } from '../../firstSteps'
import { PlanRows } from '../../shared/PlanMeters'

const card = 'rounded-2xl border bg-card p-5'

/** The first steps as a short checklist; gone once all are done, as on the classic Home. */
function Steps({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  const { can } = useAuth()
  const appearance = useAppearance()
  const [rolesReviewed] = useStoredFlag(ROLES_REVIEWED)
  const steps = onboardingSteps({ data, can, appearance, rolesReviewed })
  const done = steps.filter((step) => step.done).length
  if (done === steps.length) return null
  return (
    <section aria-labelledby="brief-steps" className={card}>
      <div className="flex items-baseline justify-between">
        <h2 id="brief-steps" className="text-sm font-bold">
          {t('onboarding.title')}
        </h2>
        <span className="text-xs text-muted-foreground tabular-nums">
          {t('onboarding.progress', { done, total: steps.length })}
        </span>
      </div>
      <span aria-hidden className="mt-3 flex h-1 overflow-hidden rounded-full bg-muted">
        <span className="h-full rounded-full bg-primary" style={{ width: `${(done / steps.length) * 100}%` }} />
      </span>
      <ol className="mt-3 flex flex-col">
        {steps.map((step) => (
          <li key={step.id}>
            <Link
              to={step.to}
              aria-label={`${t(`onboarding.steps.${step.id}`)}${step.done ? ` (${t('onboarding.done')})` : ''}`}
              className="flex items-center gap-3 rounded-lg py-2 text-sm outline-none hover:text-foreground"
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-5 shrink-0 place-items-center rounded-md border',
                  step.done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40',
                )}
              >
                {step.done && <CheckIcon className="size-3.5" strokeWidth={3} />}
              </span>
              <span className={cn(step.done && 'text-muted-foreground line-through')}>
                {t(`onboarding.steps.${step.id}`)}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Beside the brief: what is left to set up, and the plan. */
export function BriefRail({ data }: { data: Dashboard }) {
  const { t } = useTranslation()
  const plan = data.staff || data.branches || data.tenant.status === 'trial'
  return (
    <aside className="flex flex-col gap-4">
      <Steps data={data} />
      {plan && (
        <section aria-labelledby="brief-plan" className={card}>
          <h2 id="brief-plan" className="mb-1 text-sm font-bold">
            {t('home.plan.title')}
          </h2>
          <PlanRows data={data} />
        </section>
      )}
      <p className="px-1 text-xs leading-relaxed text-muted-foreground">{t('home.brief.footnote')}</p>
    </aside>
  )
}
