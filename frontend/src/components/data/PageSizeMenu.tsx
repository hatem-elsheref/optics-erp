import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { listPanelClass, optionClass } from '@/components/ui/control'
import { bridgeFocusToPanels, keepScrollInPanel, PANEL_ATTR } from '@/lib/dropdown'
import { PAGE_SIZES } from '@/lib/paging'
import { cn } from '@/lib/utils'

bridgeFocusToPanels()

/**
 * Rows per page as a quiet inline control ("Rows: 15 ▾") in the pager, opening a small menu of the sizes the API
 * takes, the current one checked. A Headless UI listbox, so arrows, type-ahead and Escape work as in a select.
 */
export function PageSizeMenu({ value, onChange }: { value: number; onChange: (size: number) => void }) {
  const { t } = useTranslation()
  return (
    <Listbox value={value} onChange={onChange}>
      <ListboxButton
        aria-label={t('list.perPage')}
        className={cn(
          'group inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-muted-foreground',
          'transition-colors duration-150 hover:bg-muted hover:text-foreground data-open:bg-muted data-open:text-foreground',
        )}
      >
        <span>{t('list.rows')}</span>
        <span className="font-bold text-foreground tabular-nums">{value}</span>
        <ChevronDownIcon
          aria-hidden
          className="size-3.5 transition-transform duration-150 group-data-open:rotate-180"
          strokeWidth={2.2}
        />
      </ListboxButton>
      <ListboxOptions
        anchor="top start"
        modal={false}
        transition
        {...{ [PANEL_ATTR]: '' }}
        {...keepScrollInPanel}
        style={{ pointerEvents: 'auto' }}
        className={cn(listPanelClass, 'w-28 min-w-28')}
      >
        {PAGE_SIZES.map((size) => (
          <ListboxOption key={size} value={size} className={optionClass}>
            <span data-option-label className="flex-1 tabular-nums">
              {size}
            </span>
            <CheckIcon aria-hidden className="invisible size-4 shrink-0 text-primary group-data-selected:visible" />
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  )
}
