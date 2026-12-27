import { useTranslation } from 'react-i18next'

import { Field } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Props = {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}

/** Stands for "not filtered": an option cannot have an empty value. */
const ALL = 'all'

export function FilterSelect({ label, value, options, onChange }: Props) {
  const { t } = useTranslation()

  return (
    <Field label={label} className="min-w-40">
      {(control) => (
        <Select value={value || ALL} onValueChange={(next) => onChange(next === ALL ? '' : next)}>
          <SelectTrigger {...control}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('audit.all')}</SelectItem>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  )
}
