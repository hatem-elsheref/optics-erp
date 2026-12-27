import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

/** The outline of a lens (an eye's almond), traced over a faint track. Same both ways, so it never mirrors. */
const LENS = 'M6 24C18 9 46 9 58 24C46 39 18 39 6 24Z'

/**
 * The loading picture: a teal stroke travels round a lens while the pupil breathes. Colours come from the theme
 * tokens; with reduced motion it rests as a drawn lens. A delayed fade-in (.lens-wrap) means a quick load never
 * flashes it.
 */
export function Loader({
  label,
  size = 'lg',
  fullscreen = false,
  className,
}: {
  label?: string
  size?: 'lg' | 'sm'
  fullscreen?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <output
      aria-live="polite"
      className={cn(
        'lens-wrap flex flex-col items-center justify-center gap-3 text-muted-foreground',
        fullscreen ? 'min-h-dvh' : 'py-16',
        className,
      )}
    >
      <svg viewBox="0 0 64 48" fill="none" aria-hidden className={size === 'lg' ? 'w-20' : 'w-14'}>
        <path d={LENS} className="lens-track" />
        <path d={LENS} pathLength={200} className="lens-line" />
        <circle cx="32" cy="24" r="6" className="lens-pupil" />
      </svg>
      <p className="text-sm font-semibold">{label ?? t('common.loading')}</p>
    </output>
  )
}
