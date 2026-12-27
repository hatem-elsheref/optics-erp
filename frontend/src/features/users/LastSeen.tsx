import { useTranslation } from 'react-i18next'

import { ago, occurredAtCairo } from '@/lib/time'

/** When someone last signed in, relative, with the full Cairo time on hover. */
export function LastSeen({ at }: { at: string | null | undefined }) {
  const { t, i18n } = useTranslation()
  if (!at) return <span className="text-muted-foreground/70">{t('users.never')}</span>
  return (
    <time dateTime={at} title={occurredAtCairo(at, i18n.language)} className="whitespace-nowrap tabular-nums">
      {ago(at, i18n.language)}
    </time>
  )
}
