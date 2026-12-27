import { useTranslation } from 'react-i18next'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

type Props = {
  /** Names the control, and leads its text ("Role: Cashier"). */
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
  /** The words for "not filtered"; "All" by default. */
  allLabel?: string
  className?: string
}

/** Stands for "not filtered": an option cannot have an empty value. */
const ALL = 'all'

/** A compact toolbar filter. Set, it lights quietly so a filtered list never passes for the whole one. */
export function FilterSelect({ label, value, options, onChange, allLabel, className }: Props) {
  const { t } = useTranslation()

  return (
    <Select value={value || ALL} onValueChange={(next) => onChange(next === ALL ? '' : next)}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          'h-9 w-auto min-w-36 gap-1.5 [&>span]:flex [&>span]:items-center [&>span]:gap-1.5',
          value && 'border-primary/40 bg-primary/6',
          className,
        )}
      >
        <span aria-hidden className="text-muted-foreground">
          {label}:
        </span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel ?? t('list.all')}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
