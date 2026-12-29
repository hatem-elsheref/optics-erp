import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

import { navRow } from './navRow'
import type { ResolvedGroup } from './useNavMenu'
import { useNavEnd } from './useScreens'

/** How long the panel waits before closing once the pointer leaves: time to cross the gap into it. */
const CLOSE_DELAY = 150
const OPEN_KEYS = ['Enter', ' ', 'ArrowDown']

/**
 * A group in the icon rail: one icon. Hover or focus shows its screens in a panel beside it; Enter, Space or an arrow
 * takes the keyboard in; Escape or Tab gives it back to the icon. `panel={false}` (the hover rail, which opens itself
 * into the full menu) draws the icon alone.
 */
export function NavGroupRail({ group, panel = true }: { group: ResolvedGroup; panel?: boolean }) {
  const { t, i18n } = useTranslation()
  const navEnd = useNavEnd()
  const rtl = i18n.dir() === 'rtl'
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const quiet = useRef(false)
  /** The next opening takes the keyboard into the panel. */
  const focusIn = useRef(false)
  const Icon = group.icon

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const show = () => {
    window.clearTimeout(timer.current)
    setOpen(true)
  }
  const hide = (delay = CLOSE_DELAY) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(false), delay)
  }
  const backToIcon = () => {
    window.clearTimeout(timer.current)
    setOpen(false)
    if (document.activeElement !== trigger.current) quiet.current = true
    trigger.current?.focus()
  }
  const inside = (node: EventTarget | null) => node instanceof Node && !!content.current?.contains(node)

  const onTriggerKey = (event: KeyboardEvent) => {
    const arrowIn = event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')
    if (!OPEN_KEYS.includes(event.key) && !arrowIn) return
    event.preventDefault()
    if (open) return void (window.clearTimeout(timer.current), content.current?.querySelector('a')?.focus())
    focusIn.current = true
    show()
  }
  const onPanelKey = (event: KeyboardEvent) => {
    if (event.key === 'Tab') return void (event.preventDefault(), backToIcon())
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const links = [...(content.current?.querySelectorAll('a') ?? [])]
    const at = links.indexOf(document.activeElement as HTMLAnchorElement)
    const next = (at + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length
    links[next]?.focus()
  }

  const button = (
    <button
      ref={trigger}
      type="button"
      aria-label={t(group.label)}
      aria-expanded={panel ? open : undefined}
      onClick={panel ? show : undefined}
      onKeyDown={panel ? onTriggerKey : undefined}
      onMouseEnter={panel ? show : undefined}
      onMouseLeave={panel ? () => hide() : undefined}
      onFocus={panel ? () => (quiet.current ? (quiet.current = false) : show()) : undefined}
      onBlur={panel ? (event) => !inside(event.relatedTarget) && hide(0) : undefined}
      className={cn(
        navRow,
        'justify-center px-0',
        open && 'bg-(--side-hover) text-(--side-ink)',
        group.current && 'bg-(--side-active) text-(--side-active-ink)',
      )}
    >
      <Icon aria-hidden className="size-[19px] shrink-0" strokeWidth={1.9} />
    </button>
  )
  if (!panel) return <li>{button}</li>

  return (
    <li>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor asChild>{button}</PopoverAnchor>
        <PopoverContent
          ref={content}
          aria-label={t(group.label)}
          side={rtl ? 'left' : 'right'}
          align="start"
          sideOffset={12}
          className="w-56 p-1.5"
          onOpenAutoFocus={(event) => {
            if (!focusIn.current) event.preventDefault()
            focusIn.current = false
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={backToIcon}
          onInteractOutside={(event) => trigger.current?.contains(event.target as Node) && event.preventDefault()}
          onMouseEnter={show}
          onMouseLeave={() => hide()}
          onBlur={(event) => !inside(event.relatedTarget) && event.relatedTarget !== trigger.current && hide(0)}
          onKeyDown={onPanelKey}
        >
          <p className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">{t(group.label)}</p>
          <ul className="flex flex-col gap-0.5">
            {group.screens.map(({ path, label, icon: ItemIcon }) => (
              <li key={path}>
                <NavLink
                  to={path}
                  end={navEnd(path)}
                  onClick={() => setOpen(false)}
                  className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground aria-[current=page]:bg-primary/12 aria-[current=page]:text-primary"
                >
                  <ItemIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.9} />
                  <span className="truncate">{t(label)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
    </li>
  )
}
