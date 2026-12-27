import { MoonIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Hint } from '@/components/ui/tooltip'
import { toggleTheme, useTheme } from '@/lib/theme'

/** Sun in the dark (go light), moon in the light (go dark). */
export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useTranslation()
  const light = useTheme() === 'light'
  const label = light ? t('shell.toDark') : t('shell.toLight')
  return (
    <Hint label={label} side="bottom">
      <Button variant="ghost" size="icon" className={className} onClick={toggleTheme} aria-label={label}>
        {light ? <MoonIcon aria-hidden strokeWidth={1.9} /> : <SunIcon aria-hidden strokeWidth={1.9} />}
      </Button>
    </Hint>
  )
}
