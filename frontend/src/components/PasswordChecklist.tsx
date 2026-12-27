import { CheckIcon, DotIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { passwordStrength, type Rule } from '@/lib/password'
import { cn } from '@/lib/utils'

const LEVELS = ['', 'weak', 'fair', 'good', 'strong'] as const
const BAR = ['', 'bg-destructive', 'bg-warning', 'bg-primary', 'bg-success'] as const

/** Four segments that fill as the password gets stronger, with the word for it. A guide only; the rules decide. */
export function StrengthMeter({ password, id }: { password: string; id?: string }) {
  const { t } = useTranslation()
  const level = passwordStrength(password)
  return (
    <div id={id} className="flex items-center gap-3">
      <div aria-hidden className="grid flex-1 grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn('h-1.5 rounded-full bg-muted transition-colors duration-200', level >= step && BAR[level])}
          />
        ))}
      </div>
      <p aria-live="polite" className="min-w-14 text-end text-xs font-medium text-muted-foreground">
        {level > 0 && (
          <>
            <span className="sr-only">{t('password.strength')}: </span>
            {t(`password.${LEVELS[level] as Exclude<(typeof LEVELS)[number], ''>}`)}
          </>
        )}
      </p>
    </div>
  )
}

/** The rules a new password must meet, ticked live as it is typed. */
export function PasswordChecklist({ rules, id }: { rules: Rule[]; id?: string }) {
  const { t } = useTranslation()
  return (
    <ul id={id} aria-label={t('password.rules')} className="grid gap-1.5 sm:grid-cols-2">
      {rules.map(({ id: rule, ok }) => (
        <li
          key={rule}
          className={cn(
            'flex items-center gap-2 text-xs transition-colors duration-200',
            ok ? 'text-success' : 'text-muted-foreground',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'grid size-4 shrink-0 place-items-center rounded-full transition-colors duration-200',
              ok ? 'bg-success/15' : 'bg-muted',
            )}
          >
            {ok ? <CheckIcon className="size-3" strokeWidth={3} /> : <DotIcon className="size-3.5" />}
          </span>
          <span>
            {t(`password.rule.${rule}`)}
            <span className="sr-only"> — {t(ok ? 'password.met' : 'password.notMet')}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
