import { CommandItem } from '@/components/ui/command'
import { Kbd } from '@/components/ui/kbd'
import { cn } from '@/lib/utils'

import type { LauncherItem } from './useLauncherItems'

/** A launcher row: icon tile, label and hint, then its count or its key. */
export function LauncherRow({ item }: { item: LauncherItem }) {
  const Icon = item.icon
  const warning = item.badge !== undefined
  return (
    <CommandItem
      value={`${item.id} ${item.label} ${item.hint ?? ''}`}
      onSelect={item.run}
      className="min-h-14 gap-3.5 rounded-xl px-3 data-[selected=true]:bg-muted"
    >
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-xl',
          warning ? 'bg-warning/12 [&_svg]:!text-warning' : 'bg-muted',
        )}
      >
        <Icon aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-bold">{item.label}</span>
        {item.hint && <span className="truncate text-xs font-normal text-muted-foreground">{item.hint}</span>}
      </span>
      {warning && (
        <span className="grid h-6 min-w-6 place-items-center rounded-md bg-warning/12 px-1.5 text-xs font-bold text-warning tabular-nums">
          {item.badge}
        </span>
      )}
      {item.key && <Kbd aria-hidden>{item.key.label}</Kbd>}
    </CommandItem>
  )
}
