import { useTranslation } from 'react-i18next'

import { Combobox } from '@/components/ui/combobox'
import { Select, type SelectOption } from '@/components/ui/select'
import { cn } from '@/lib/utils'

type Props = {
  /** Names the control, and leads its text ("Role: Cashier"). */
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  /** The words for "not filtered"; "All" by default. */
  allLabel?: string
  /** Type to filter: on by default from 8 options (people, long lists). */
  searchable?: boolean
  className?: string
}

/**
 * A compact toolbar filter on the app's Select (or Combobox for long lists). Set, it lights quietly so a filtered list
 * never passes for the whole one.
 */
export function FilterSelect({ label, value, options, onChange, allLabel, searchable, className }: Props) {
  const { t } = useTranslation()
  const all = allLabel ?? t('list.all')

  if (searchable ?? options.length > 8) {
    return (
      <Combobox
        aria-label={label}
        prefix={label}
        placeholder={all}
        value={value}
        options={options}
        onChange={onChange}
        clearable
        lit={value !== ''}
        size="sm"
        // A fixed width in the toolbar (it would grow to the input's own width); full width in the popover and sheet.
        className={cn('w-(--filter-w,12rem)', className)}
      />
    )
  }

  return (
    <Select
      aria-label={label}
      prefix={label}
      value={value}
      options={[{ value: '', label: all }, ...options]}
      onChange={onChange}
      lit={value !== ''}
      size="sm"
      className={className}
    />
  )
}
