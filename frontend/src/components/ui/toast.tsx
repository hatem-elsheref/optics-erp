import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { useTranslation } from 'react-i18next'

/** shadcn's toast is sonner. Show one with `toast` from 'sonner'; mount this once (Providers does). */
export function Toaster(props: ToasterProps) {
  const { t, i18n } = useTranslation()
  return (
    <Sonner
      dir={i18n.dir()}
      position="top-center"
      richColors
      containerAriaLabel={t('common.notifications')}
      toastOptions={{ className: 'font-sans' }}
      {...props}
    />
  )
}
