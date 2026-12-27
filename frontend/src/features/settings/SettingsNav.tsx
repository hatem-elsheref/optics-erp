import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { cn } from '@/lib/utils'

import { SECTIONS, type SectionId } from './sections'

/**
 * The sections of Settings. Wide screens: a list beside the content, the open section lit. Phone: the same list
 * full width with a line about each and a chevron, opening the section on its own page.
 */
export function SettingsNav({ current, stacked = false }: { current?: SectionId; stacked?: boolean }) {
  const { t, i18n } = useTranslation()
  const Chevron = i18n.dir() === 'rtl' ? ChevronLeftIcon : ChevronRightIcon

  return (
    <nav aria-label={t('settings.sections')}>
      <ul className={cn('flex flex-col', stacked ? 'overflow-hidden rounded-2xl border bg-card' : 'gap-1')}>
        {SECTIONS.map(({ id, icon: Icon, label, hint }) => (
          <li key={id} className={cn(stacked && 'border-b last:border-b-0')}>
            <Link
              to={`/settings/${id}`}
              aria-current={current === id ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 text-sm font-semibold transition-colors duration-150',
                stacked
                  ? 'min-h-16 px-4 py-3 hover:bg-muted/50'
                  : 'h-(--nav-h) rounded-lg px-3 text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-primary/12 aria-[current=page]:text-primary',
              )}
            >
              <span
                className={cn(
                  'grid shrink-0 place-items-center',
                  stacked && 'size-9 rounded-xl bg-muted text-muted-foreground',
                )}
              >
                <Icon aria-hidden className="size-[18px]" strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate">{t(label)}</span>
                {stacked && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{t(hint)}</span>}
              </span>
              {stacked && <Chevron aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
