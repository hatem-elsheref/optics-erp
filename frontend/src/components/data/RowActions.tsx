import { EllipsisVerticalIcon, type LucideIcon } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

export type RowAction = {
  label: string
  icon?: LucideIcon
  /** `opener` is the menu's button: it gets the focus back when what this opens closes. */
  onSelect?: (opener: HTMLElement) => void
  /** A link to another screen instead of an action. */
  to?: string
  destructive?: boolean
  /** A change is on its way: the item stays reachable (`aria-disabled`) but does nothing. */
  busy?: boolean
  /** Starts a new group with a line above it. */
  separated?: boolean
}

type Props = {
  /** Names the menu's button for screen readers ("Actions for Sara"). */
  label: string
  actions: RowAction[]
  className?: string
}

/**
 * A row's actions behind one ⋮ button. What an item opens (a sheet, a confirmation) is opened once the menu has
 * closed and handed the focus back, so that dialog takes the focus cleanly and returns it to the ⋮ button.
 */
export function RowActions({ label, actions, className }: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const chosen = useRef<RowAction | null>(null)

  if (actions.length === 0) return null

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        ref={trigger}
        aria-label={label}
        // Enter on the button is the button's, not the row's.
        onKeyDown={(event) => event.stopPropagation()}
        className={cn(
          'grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-muted data-[state=open]:text-foreground',
          className,
        )}
      >
        <EllipsisVerticalIcon aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-44"
        onCloseAutoFocus={(event) => {
          const action = chosen.current
          chosen.current = null
          if (!action || !trigger.current) return
          event.preventDefault()
          trigger.current.focus()
          action.onSelect?.(trigger.current)
        }}
      >
        {actions.map((action) => (
          <ActionItem key={action.label} action={action} onChosen={(picked) => (chosen.current = picked)} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ActionItem({ action, onChosen }: { action: RowAction; onChosen: (action: RowAction) => void }) {
  const Icon = action.icon
  if (action.to) {
    return (
      <>
        {action.separated && <DropdownMenuSeparator />}
        <DropdownMenuItem asChild>
          <Link to={action.to}>
            {Icon && <Icon aria-hidden />}
            {action.label}
          </Link>
        </DropdownMenuItem>
      </>
    )
  }
  return (
    <>
      {action.separated && <DropdownMenuSeparator />}
      <DropdownMenuItem
        variant={action.destructive ? 'destructive' : undefined}
        aria-disabled={action.busy || undefined}
        className="aria-disabled:opacity-50"
        onSelect={() => {
          if (!action.busy) onChosen(action)
        }}
      >
        {Icon && <Icon aria-hidden />}
        {action.label}
      </DropdownMenuItem>
    </>
  )
}
