import {
  Combobox as HCombobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from '@headlessui/react'
import { ChevronsUpDownIcon, Loader2Icon, PlusIcon, XIcon } from 'lucide-react'
import { Fragment, useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { controlClass, listPanelClass, optionClass } from '@/components/ui/control'
import { GroupTitle, OptionBody, type SelectOption } from '@/components/ui/select'
import { matches } from '@/lib/match'
import { bridgeFocusToPanels, keepScrollInPanel, PANEL_ATTR } from '@/lib/dropdown'
import { cn } from '@/lib/utils'

bridgeFocusToPanels()

const CREATE = '\u0000create'

type ComboboxProps = {
  value: string
  onChange: (value: string) => void
  options: readonly SelectOption[]
  placeholder: string
  /** Shown when nothing matches; "No matches" by default. */
  emptyText?: string
  /** A × that takes the choice off (for a filter or an optional field). */
  clearable?: boolean
  /** The chosen option when it is not in `options` (a server search replaced the list). */
  selected?: SelectOption
  /** Called as the person types. With it, `options` is taken as already filtered (server search). */
  onQueryChange?: (query: string) => void
  /** The server search is running. */
  loading?: boolean
  /** A last row that turns what was typed into a new record ("+ Add «x»"); returns the new value once saved. */
  create?: { label: (query: string) => string; onCreate: (query: string) => Promise<string | void> | string | void }
  /** Muted words before the value, for toolbar filters ("Who"). */
  prefix?: string
  lit?: boolean
  size?: 'default' | 'sm'
  id?: string
  disabled?: boolean
  className?: string
  ref?: Ref<HTMLInputElement>
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/**
 * A searchable dropdown (ported from Borshama, on Headless UI): type to filter, arrows and Enter to pick, groups,
 * a hint line and a picture per option, a clear button, server search, and creating what is not there yet. The input
 * keeps the focus throughout, so it works inside dialogs and sheets.
 */
export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  emptyText,
  clearable,
  selected,
  onQueryChange,
  loading,
  create,
  prefix,
  lit,
  size = 'default',
  className,
  ref,
  ...rest
}: ComboboxProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const shown = onQueryChange ? options : options.filter((option) => matches(option, query))
  const current = options.find((option) => option.value === value) ?? (selected?.value === value ? selected : undefined)
  const typed = query.trim()
  const exact = shown.some((option) => option.label.trim().toLowerCase() === typed.toLowerCase())

  return (
    <HCombobox
      immediate
      value={value}
      disabled={rest.disabled}
      onClose={() => {
        setQuery('')
        onQueryChange?.('')
      }}
      onChange={async (next: string | null) => {
        if (next === CREATE) {
          const made = await create?.onCreate(typed)
          if (made) onChange(made)
        } else if (next !== null) onChange(next)
      }}
    >
      <div className={cn('relative', size === 'sm' ? 'w-auto min-w-44' : 'w-full', className)}>
        {prefix && (
          <span
            aria-hidden
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
          >
            {prefix}:
          </span>
        )}
        <ComboboxInput
          ref={ref}
          id={rest.id}
          aria-label={rest['aria-label']}
          aria-invalid={rest['aria-invalid']}
          aria-describedby={rest['aria-describedby']}
          placeholder={current?.label || placeholder}
          displayValue={() => current?.label ?? ''}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setQuery(event.target.value)
            onQueryChange?.(event.target.value)
          }}
          style={prefix ? { paddingInlineStart: `calc(${prefix.length + 1}ch + 1rem)` } : undefined}
          className={cn(
            controlClass,
            'pe-16 data-open:border-ring data-open:ring-2 data-open:ring-ring/15',
            current && 'placeholder:text-foreground',
            size === 'sm' && 'h-9',
            lit && 'border-primary/40 bg-primary/6',
          )}
        />
        <span className="absolute inset-y-0 end-1 flex items-center gap-0.5">
          {loading && <Loader2Icon aria-hidden className="size-4 animate-spin text-muted-foreground" />}
          {clearable && current && !rest.disabled && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <XIcon aria-hidden className="size-3.5" />
              <span className="sr-only">{t('select.clear')}</span>
            </button>
          )}
          <ComboboxButton
            aria-label={rest['aria-label'] ?? placeholder}
            className="grid size-7 place-items-center rounded-md text-muted-foreground"
          >
            <ChevronsUpDownIcon aria-hidden className="size-4" />
          </ComboboxButton>
        </span>
      </div>
      <ComboboxOptions
        anchor="bottom start"
        modal={false}
        transition
        {...{ [PANEL_ATTR]: '' }}
        {...keepScrollInPanel}
        style={{ pointerEvents: 'auto' }}
        className={cn(listPanelClass, 'min-w-(--input-width)')}
      >
        {shown.length === 0 && !(create && typed) && (
          <div className="px-3 py-6 text-center text-sm text-muted-foreground">
            {loading ? t('common.loading') : (emptyText ?? t('select.empty'))}
          </div>
        )}
        {shown.map((option, index) => (
          <Fragment key={option.value}>
            <GroupTitle group={option.group} previous={shown[index - 1]?.group} first={index === 0} />
            <ComboboxOption value={option.value} disabled={option.disabled} className={optionClass}>
              <OptionBody option={option} />
            </ComboboxOption>
          </Fragment>
        ))}
        {create && typed && !exact && (
          <>
            {shown.length > 0 && <div aria-hidden className="mx-1 my-1 h-px bg-border" />}
            <ComboboxOption value={CREATE} className={cn(optionClass, 'font-bold text-primary')}>
              <PlusIcon aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{create.label(typed)}</span>
            </ComboboxOption>
          </>
        )}
      </ComboboxOptions>
    </HCombobox>
  )
}
