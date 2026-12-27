import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react'
import { Fragment, type ReactNode, type Ref } from 'react'

import { controlClass, listPanelClass, optionClass } from '@/components/ui/control'
import { bridgeFocusToPanels, keepScrollInPanel, PANEL_ATTR } from '@/lib/dropdown'
import { cn } from '@/lib/utils'

bridgeFocusToPanels()

export type SelectOption<T extends string = string> = {
  value: T
  label: string
  /** A second, quieter line under the label. */
  hint?: string
  /** Before the label: an avatar, a colour dot, an icon tile. */
  picture?: ReactNode
  /** A title above the first option of each group; the options of a group come one after the other. */
  group?: string
  disabled?: boolean
}

type SelectProps<T extends string> = {
  value: T
  onChange: (value: T) => void
  options: readonly SelectOption<T>[]
  /** Shown while nothing is chosen. */
  placeholder?: string
  /** Muted words before the value inside the button ("Role: Cashier"), for toolbar filters. */
  prefix?: string
  /** The chosen value narrows something (a set filter): the button lights quietly. */
  lit?: boolean
  size?: 'default' | 'sm'
  id?: string
  disabled?: boolean
  className?: string
  ref?: Ref<HTMLButtonElement>
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * The app's dropdown for short fixed lists, on Headless UI's Listbox (ported from Borshama): type-ahead, arrows,
 * Home/End, Escape, and screen readers work as in a native select; the panel follows the page direction. For long or
 * searched lists use `Combobox`.
 */
export function Select<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  prefix,
  lit,
  size = 'default',
  className,
  ref,
  ...rest
}: SelectProps<T>) {
  const current = options.find((option) => option.value === value)
  return (
    <Listbox value={value} onChange={onChange} disabled={rest.disabled}>
      <ListboxButton
        ref={ref}
        id={rest.id}
        aria-label={rest['aria-label']}
        aria-invalid={rest['aria-invalid']}
        aria-describedby={rest['aria-describedby']}
        className={cn(
          controlClass,
          'flex cursor-default items-center justify-between gap-2 text-start data-open:border-ring data-open:ring-2 data-open:ring-ring/15',
          size === 'sm' && 'h-9 w-auto min-w-36',
          lit && 'border-primary/40 bg-primary/6',
          className,
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          {prefix && <span className="shrink-0 text-muted-foreground">{prefix}:</span>}
          {current?.picture}
          <span className={cn('truncate', !current && 'text-muted-foreground/70')}>
            {current?.label ?? placeholder ?? '—'}
          </span>
        </span>
        <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </ListboxButton>
      <ListboxOptions
        anchor="bottom start"
        modal={false}
        transition
        {...{ [PANEL_ATTR]: '' }}
        {...keepScrollInPanel}
        style={{ pointerEvents: 'auto' }}
        className={listPanelClass}
      >
        {options.map((option, index) => (
          <Fragment key={option.value}>
            <GroupTitle group={option.group} previous={options[index - 1]?.group} first={index === 0} />
            <ListboxOption value={option.value} disabled={option.disabled} className={optionClass}>
              <OptionBody option={option} />
            </ListboxOption>
          </Fragment>
        ))}
      </ListboxOptions>
    </Listbox>
  )
}

/** A group's title, above its first option. */
export function GroupTitle({ group, previous, first }: { group?: string; previous?: string; first: boolean }) {
  if (!group || group === previous) return null
  return (
    <div
      role="presentation"
      className={cn('px-2.5 pt-2 pb-1 text-xs font-bold text-muted-foreground', !first && 'mt-1 border-t')}
    >
      {group}
    </div>
  )
}

/** Picture, label and hint, then the check of the chosen one. Shared by Select and Combobox. */
export function OptionBody({ option }: { option: SelectOption }) {
  return (
    <>
      {option.picture}
      <span className="min-w-0 flex-1">
        <span data-option-label className="block break-words">
          {option.label}
        </span>
        {option.hint && (
          <span className="block truncate text-xs font-normal text-muted-foreground">
            <bdi>{option.hint}</bdi>
          </span>
        )}
      </span>
      <CheckIcon aria-hidden className="invisible size-4 shrink-0 text-primary group-data-selected:visible" />
    </>
  )
}
