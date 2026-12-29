import { LanguagesIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { Button } from '@/components/ui/button'
import { switchLanguage } from '@/i18n'
import { cn } from '@/lib/utils'

const onBrandClass = 'text-white/85 hover:bg-white/12 hover:text-white active:bg-white/16'

/**
 * Language and theme before signing in. Nobody is signed in yet, so the language stays in this browser; signing in
 * applies the account's own. `onBrand` is the white version for the phone's coloured band.
 */
export function LoginCorner({ onBrand = false, className }: { onBrand?: boolean; className?: string }) {
  const { t, i18n } = useTranslation()
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button
        variant="ghost"
        className={cn(onBrand && onBrandClass)}
        onClick={() => void switchLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
      >
        <LanguagesIcon aria-hidden />
        {t('common.language')}
      </Button>
      <ThemeToggle className={cn(onBrand && onBrandClass)} />
    </div>
  )
}
