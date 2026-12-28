import { BoxIcon, ClipboardListIcon, EyeIcon, ReceiptIcon, UsersRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const SOON = [
  { id: 'customer', icon: UsersRoundIcon },
  { id: 'prescription', icon: EyeIcon },
  { id: 'job', icon: ClipboardListIcon },
  { id: 'invoice', icon: ReceiptIcon },
  { id: 'stock', icon: BoxIcon },
] as const

/** The modules on the way, as dashed chips: named so the counter knows they are coming, never counted. */
export function ComingSoon() {
  const { t } = useTranslation()
  return (
    <div className="px-3 pt-3 pb-2">
      <p className="pb-2 text-xs font-medium text-muted-foreground">{t('home.launcher.soon')}</p>
      <ul className="flex flex-wrap gap-2">
        {SOON.map(({ id, icon: Icon }) => (
          <li
            key={id}
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-dashed border-muted-foreground/30 px-3 text-sm text-muted-foreground"
          >
            <Icon aria-hidden className="size-3.5" />
            {t(`home.launcher.soonItems.${id}`)}
          </li>
        ))}
      </ul>
    </div>
  )
}
