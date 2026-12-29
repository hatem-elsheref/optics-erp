import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { soft } from '@/lib/motion'
import { useStoredFlag } from '@/lib/storedFlag'
import { cn } from '@/lib/utils'

import { SubNavItem } from './NavItem'
import { navRow } from './navRow'
import type { ResolvedGroup } from './useNavMenu'

/**
 * A group in the open sidebar: a header that folds its screens away, remembered per browser. The group that holds
 * the current page opens itself when one arrives there (and may still be folded by hand).
 */
export function NavGroupSection({ group }: { group: ResolvedGroup }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useStoredFlag(`optics.nav.${group.key}`)
  const id = useId()
  const reduce = useReducedMotion()
  const rtl = i18n.dir() === 'rtl'
  const Chevron = rtl ? ChevronLeftIcon : ChevronRightIcon
  const Icon = group.icon

  const { current } = group
  useEffect(() => {
    if (current) setOpen(true)
  }, [current, setOpen])

  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn(
          navRow,
          group.current && (open ? 'text-(--side-ink)' : 'bg-(--side-active) text-(--side-active-ink)'),
        )}
      >
        <Icon
          aria-hidden
          className={cn('size-[19px] shrink-0', group.current && 'text-(--side-active-ink)')}
          strokeWidth={1.9}
        />
        <span className="min-w-0 flex-1 truncate text-start">{t(group.label)}</span>
        <Chevron
          aria-hidden
          strokeWidth={2}
          className={cn(
            'size-4 shrink-0 opacity-60 transition-transform duration-200 ease-out motion-reduce:transition-none',
            open && (rtl ? '-rotate-90' : 'rotate-90'),
          )}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            key="screens"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={reduce ? { duration: 0 } : soft}
            className="overflow-hidden"
          >
            <ul className="ms-[21px] mt-0.5 mb-1 flex flex-col gap-0.5 border-s border-(--side-hair) ps-2.5">
              {group.screens.map((screen) => (
                <SubNavItem key={screen.path} screen={screen} />
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}
