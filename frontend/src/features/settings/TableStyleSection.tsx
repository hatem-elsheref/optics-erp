import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Switch } from '@/components/ui/switch'
import { TABLE_STYLES, setAppearance, useAppearance, type TableStyle } from '@/lib/appearance'
import { cn } from '@/lib/utils'

import { ChoiceCards } from './ChoiceCards'
import { Group } from './Group'

/** Classic lines or floating rows for every list, with zebra stripes (classic only) and the sticky header. */
export function TableStyleSection() {
  const { t } = useTranslation()
  const { tableStyle, tableZebra, tableSticky } = useAppearance()
  const classic = tableStyle === 'classic'

  return (
    <Group title={t('settings.table.title')} hint={t('settings.table.hint')}>
      <ChoiceCards
        label={t('settings.table.title')}
        value={tableStyle}
        onChange={(next) => setAppearance({ tableStyle: next })}
        className="sm:grid-cols-2 xl:grid-cols-2"
        choices={TABLE_STYLES.map((value) => ({
          value,
          label: t(`settings.table.${value}`),
          hint: t(`settings.table.${value}Hint`),
          preview: <TableThumb style={value} zebra={tableZebra} />,
        }))}
      />
      <div className="mt-4 divide-y rounded-xl border">
        <Toggle
          label={t('settings.table.zebra')}
          hint={classic ? t('settings.table.zebraHint') : t('settings.table.zebraClassicOnly')}
          checked={classic && tableZebra}
          disabled={!classic}
          onChange={(on) => setAppearance({ tableZebra: on })}
        />
        <Toggle
          label={t('settings.table.sticky')}
          hint={t('settings.table.stickyHint')}
          checked={tableSticky}
          onChange={(on) => setAppearance({ tableSticky: on })}
        />
      </div>
    </Group>
  )
}

type ToggleProps = {
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}

function Toggle({ label, hint, checked, disabled, onChange }: ToggleProps) {
  const id = useId()
  return (
    <div className={cn('flex items-center gap-3 px-4 py-3', disabled && 'opacity-60')}>
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer leading-tight select-none">
        <span className="block text-sm font-medium">{label}</span>
        <span id={`${id}-hint`} className="mt-0.5 block text-xs text-muted-foreground">
          {hint}
        </span>
      </label>
      <Switch
        id={id}
        aria-describedby={`${id}-hint`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  )
}

/** A list in miniature, drawn with the real tokens: one lined card, or rows floating apart. */
function TableThumb({ style, zebra }: { style: TableStyle; zebra: boolean }) {
  const rows = [0, 1, 2, 3]
  const line = (i: number) => (
    <>
      <span className="size-1.5 shrink-0 rounded-full bg-primary/70" />
      <span className={cn('h-1 rounded-sm bg-foreground/25', i % 2 ? 'w-1/4' : 'w-1/3')} />
      <span className="ms-auto h-1 w-1/6 rounded-sm bg-muted-foreground/30" />
    </>
  )
  if (style === 'floating') {
    return (
      <span className="flex h-full flex-col gap-1">
        <span className="flex h-2 shrink-0 items-center gap-2 px-2">
          <span className="h-0.5 w-1/5 rounded-sm bg-muted-foreground/40" />
          <span className="ms-auto h-0.5 w-1/6 rounded-sm bg-muted-foreground/40" />
        </span>
        {rows.map((i) => (
          <span
            key={i}
            className={cn(
              'flex h-3 shrink-0 items-center gap-1.5 rounded-[4px] border bg-card px-2',
              i === 1 && 'border-primary/50 shadow-[0_2px_4px_rgb(var(--shadow-color)/0.18)]',
            )}
          >
            {line(i)}
          </span>
        ))}
      </span>
    )
  }
  return (
    <span className="flex h-full flex-col overflow-hidden rounded-md border bg-card">
      <span className="h-3 shrink-0 bg-muted" />
      {rows.map((i) => (
        <span
          key={i}
          className={cn('flex h-3.5 shrink-0 items-center gap-1.5 border-t px-2', zebra && i % 2 && 'bg-muted/60')}
        >
          {line(i)}
        </span>
      ))}
    </span>
  )
}
