import {
  Combobox as HCombobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from '@headlessui/react'
import { ChevronsUpDownIcon, XIcon } from 'lucide-react'
import { Fragment, useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { listPanelClass, optionClass } from '@/components/ui/control'
import { GroupTitle, OptionBody, type SelectOption } from '@/components/ui/select'
import { matches } from '@/lib/match'
import { bridgeFocusToPanels, keepScrollInPanel, PANEL_ATTR } from '@/lib/dropdown'
import { cn } from '@/lib/utils'

bridgeFocusToPanels()

type Props = {
  value: string[]
  onChange: (value: string[]) => void
  options: readonly SelectOption[]
  placeholder: string
  emptyText?: string
  id?: string
  disabled?: boolean
  className?: string
  ref?: Ref<HTMLInputElement>
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * Several choices from a list, shown as chips in the field (branch assignment). Type to filter; Enter or a click
 * toggles an option; Backspace in an empty field takes the last chip off; each chip has its own ×.
 */
export function MultiCombobox({ value, onChange, options, placeholder, emptyText, className, ref, ...rest }: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const shown = options.filter((option) => matches(option, query))
  const chosen = value.map(
    (id) => options.find((option) => option.value === id) ?? ({ value: id, label: id } satisfies SelectOption),
  )

  return (
    <HCombobox
      multiple
      immediate
      value={value}
      onChange={onChange}
      onClose={() => setQuery('')}
      disabled={rest.disabled}
    >
      <div
        className={cn(
          'flex min-h-(--control-h) w-full flex-wrap items-center gap-1.5 rounded-lg border border-input bg-(--field) py-1.5 ps-2 pe-9 text-sm',
          'relative transition-[border-color,box-shadow] duration-150 hover:border-muted-foreground/40',
          'focus-within:border-ring focus-within:bg-card focus-within:ring-2 focus-within:ring-ring/15',
          rest['aria-invalid'] && 'border-destructive',
          className,
        )}
      >
        {chosen.map((option) => (
          <span
            key={option.value}
            className="inline-flex h-7 max-w-full items-center gap-1 rounded-md border bg-card ps-2 pe-1 text-xs font-medium"
          >
            <span data-chip-label className="truncate">
              {option.label}
            </span>
            <button
              type="button"
              onClick={() => onChange(value.filter((id) => id !== option.value))}
              className="grid size-5 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <XIcon aria-hidden className="size-3" />
              <span className="sr-only">{t('select.remove', { name: option.label })}</span>
            </button>
          </span>
        ))}
        <ComboboxInput
          ref={ref}
          id={rest.id}
          aria-label={rest['aria-label']}
          aria-invalid={rest['aria-invalid']}
          aria-describedby={rest['aria-describedby']}
          value={query}
          placeholder={value.length === 0 ? placeholder : t('select.addMore')}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Backspace' && query === '' && value.length > 0) onChange(value.slice(0, -1))
          }}
          className="h-7 min-w-24 flex-1 bg-transparent px-1 outline-none placeholder:text-muted-foreground/70"
        />
        <ComboboxButton
          aria-label={rest['aria-label'] ?? placeholder}
          className="absolute end-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground"
        >
          <ChevronsUpDownIcon aria-hidden className="size-4" />
        </ComboboxButton>
      </div>
      <ComboboxOptions
        anchor="bottom start"
        modal={false}
        transition
        {...{ [PANEL_ATTR]: '' }}
        {...keepScrollInPanel}
        style={{ pointerEvents: 'auto' }}
        className={cn(listPanelClass, 'min-w-64')}
      >
        {shown.length === 0 && (
          <div className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText ?? t('select.empty')}</div>
        )}
        {shown.map((option, index) => (
          <Fragment key={option.value}>
            <GroupTitle group={option.group} previous={shown[index - 1]?.group} first={index === 0} />
            <ComboboxOption value={option.value} disabled={option.disabled} className={optionClass}>
              <OptionBody option={option} />
            </ComboboxOption>
          </Fragment>
        ))}
      </ComboboxOptions>
    </HCombobox>
  )
}
