import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { useTranslation } from 'react-i18next'

import { useTheme } from '@/lib/theme'

/** shadcn's toast is sonner. Show one with `toast` from 'sonner'; mount this once (Providers does). */
export function Toaster(props: ToasterProps) {
  const { t, i18n } = useTranslation()
  const theme = useTheme()
  return (
    <Sonner
      dir={i18n.dir()}
      theme={theme}
      position="top-center"
      richColors
      containerAriaLabel={t('common.notifications')}
      toastOptions={{ className: 'font-sans !rounded-xl !shadow-[var(--shadow-pop)]' }}
      {...props}
    />
  )
}
