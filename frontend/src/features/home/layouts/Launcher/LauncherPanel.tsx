import { CornerDownLeftIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useScreens } from '@/components/layout/useScreens'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList } from '@/components/ui/command'
import { Kbd } from '@/components/ui/kbd'
import { useDesktop } from '@/lib/useMediaQuery'

import type { Dashboard } from '../../api'
import { LauncherRow } from './LauncherRow'
import { ComingSoon } from './ComingSoon'
import { useItemKeys } from './useItemKeys'
import { useLauncherItems } from './useLauncherItems'

/**
 * The launcher: a command panel that is always open. "Needs you now", the actions with their keys, what is coming;
 * typing filters like Ctrl+K and also reaches every screen. Enter runs the highlighted row, Esc clears.
 */
export function LauncherPanel({ data, footer }: { data: Dashboard; footer?: React.ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const screens = useScreens()
  const desktop = useDesktop()
  const [search, setSearch] = useState('')
  const { needs, actions } = useLauncherItems(data)
  useItemKeys(actions)
  const typed = search.trim() !== ''
  const input = useRef<HTMLInputElement>(null)
  // Keyboard first at the counter; on a phone the keyboard would cover the panel.
  useEffect(() => {
    if (desktop) input.current?.focus({ preventScroll: true })
  }, [desktop])

  return (
    <Command loop label={t('home.launcher.title')} className="overflow-hidden rounded-2xl border bg-card">
      <CommandInput
        value={search}
        onValueChange={setSearch}
        ref={input}
        placeholder={t('home.launcher.placeholder')}
        aria-label={t('home.launcher.placeholder')}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && search) {
            event.preventDefault()
            setSearch('')
          }
        }}
        className="h-16 text-lg"
      />
      <CommandList className="max-h-none">
        <CommandEmpty>{t('home.launcher.empty')}</CommandEmpty>
        {needs.length > 0 && (
          <CommandGroup heading={t('home.launcher.needs')}>
            {needs.map((item) => (
              <LauncherRow key={item.id} item={item} />
            ))}
          </CommandGroup>
        )}
        {actions.length > 0 && (
          <CommandGroup
            heading={t('home.launcher.actions')}
            className="[&_[cmdk-group-items]]:grid sm:[&_[cmdk-group-items]]:grid-cols-2"
          >
            {actions.map((item) => (
              <LauncherRow key={item.id} item={item} />
            ))}
          </CommandGroup>
        )}
        {typed && (
          <CommandGroup heading={t('command.navigate')}>
            {screens.map((screen) => (
              <LauncherRow
                key={screen.path}
                item={{
                  id: `nav ${screen.path}`,
                  label: t(screen.label),
                  icon: screen.icon,
                  run: () => void navigate(screen.path),
                }}
              />
            ))}
          </CommandGroup>
        )}
        {!typed && <ComingSoon />}
      </CommandList>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-5 py-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          {t('command.move')}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>
            <CornerDownLeftIcon aria-hidden className="size-3" />
          </Kbd>
          {t('home.launcher.run')}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          {t('home.launcher.clear')}
        </span>
        {footer && <span className="ms-auto">{footer}</span>}
      </div>
    </Command>
  )
}
