import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'

/** A phone left to right, flagged when it is not a checked Egyptian mobile. */
export function Phone({ number, verified }: { number: string | null; verified: boolean }) {
  const { t } = useTranslation()
  if (!number) return <span className="text-muted-foreground">—</span>
  return (
    <span className="inline-flex items-center gap-2">
      <span dir="ltr" className="tabular-nums">
        {number}
      </span>
      {!verified && (
        <Badge tone="outline" className="h-5 px-2 text-[11px]">
          {t('customers.unverified')}
        </Badge>
      )}
    </span>
  )
}
