import { useTranslation } from 'react-i18next'

import { RelativeTime } from '@/components/RelativeTime'

/** When someone last signed in, relative, with the full Cairo time on hover. */
export function LastSeen({ at }: { at: string | null | undefined }) {
  const { t } = useTranslation()
  if (!at) return <span className="text-muted-foreground/70">{t('users.never')}</span>
  return <RelativeTime at={at} />
}
