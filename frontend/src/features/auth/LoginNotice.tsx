import { CircleAlertIcon, TimerIcon, UserRoundXIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { clockOf } from '@/lib/countdown'

import { AuthAlert } from './AuthLayout'

export type Notice = { kind: 'throttled' } | { kind: 'inactive' } | { kind: 'other'; text: string }

/** What refused a sign-in, when it is not one field's fault. The wait counts down and then says "try now". */
export function LoginNotice({ notice, secondsLeft }: { notice: Notice; secondsLeft: number }) {
  const { t } = useTranslation()
  if (notice.kind === 'throttled') {
    return (
      <AuthAlert tone="warning" icon={TimerIcon}>
        {secondsLeft > 0 ? (
          <>
            {t('auth.throttled')} {t('auth.tryIn')}{' '}
            <span className="tabular-nums" dir="ltr">
              {clockOf(secondsLeft)}
            </span>
          </>
        ) : (
          t('auth.tryNow')
        )}
      </AuthAlert>
    )
  }
  if (notice.kind === 'inactive') {
    return (
      <AuthAlert icon={UserRoundXIcon}>
        <p>{t('errors.account_inactive')}</p>
        <p className="mt-0.5 text-xs font-normal opacity-85">{t('auth.inactiveHint')}</p>
      </AuthAlert>
    )
  }
  return <AuthAlert icon={CircleAlertIcon}>{notice.text}</AuthAlert>
}
