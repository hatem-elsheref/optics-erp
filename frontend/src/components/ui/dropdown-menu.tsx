import { CheckIcon } from 'lucide-react'
import { DropdownMenu as Menu } from 'radix-ui'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

export const DropdownMenu = Menu.Root
export const DropdownMenuTrigger = Menu.Trigger
export const DropdownMenuGroup = Menu.Group
export const DropdownMenuRadioGroup = Menu.RadioGroup

const item = cn(
  'relative flex min-h-9 cursor-default items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-foreground outline-none select-none',
  'focus:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
  '[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground focus:[&_svg]:text-foreground',
)

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        collisionPadding={12}
        className={cn(
          'z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-48 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-[var(--shadow-pop)]',
          'data-[state=open]:animate-[pop-in_140ms_cubic-bezier(0.22,1,0.36,1)] data-[state=closed]:animate-[pop-out_90ms_ease-in]',
          className,
        )}
        {...props}
      />
    </Menu.Portal>
  )
}

export function DropdownMenuItem({
  className,
  variant,
  ...props
}: ComponentProps<typeof Menu.Item> & { variant?: 'destructive' }) {
  return (
    <Menu.Item
      className={cn(
        item,
        variant === 'destructive' &&
          'text-destructive focus:bg-destructive/10 [&_svg]:text-destructive focus:[&_svg]:text-destructive',
        className,
      )}
      {...props}
    />
  )
}

/** A choice among several; `tile` drops the check mark (the item shows it is chosen itself). */
export function DropdownMenuRadioItem({
  className,
  children,
  tile,
  ...props
}: ComponentProps<typeof Menu.RadioItem> & { tile?: boolean }) {
  return (
    <Menu.RadioItem className={cn(item, !tile && 'ps-8', className)} {...props}>
      {!tile && (
        <Menu.ItemIndicator className="absolute start-2.5 text-primary">
          <CheckIcon className="!text-primary" />
        </Menu.ItemIndicator>
      )}
      {children}
    </Menu.RadioItem>
  )
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof Menu.Label>) {
  return <Menu.Label className={cn('px-2.5 py-1.5 text-xs font-medium text-muted-foreground', className)} {...props} />
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof Menu.Separator>) {
  return <Menu.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
}

export function DropdownMenuCheckboxItem({ className, children, ...props }: ComponentProps<typeof Menu.CheckboxItem>) {
  return (
    <Menu.CheckboxItem className={cn(item, 'ps-8', className)} {...props}>
      <Menu.ItemIndicator className="absolute start-2.5">
        <CheckIcon className="!text-primary" />
      </Menu.ItemIndicator>
      {children}
    </Menu.CheckboxItem>
  )
}

/** A key hint at the end of an item. */
export function DropdownMenuShortcut({ className, ...props }: ComponentProps<'span'>) {
  return <span dir="ltr" className={cn('ms-auto text-xs text-muted-foreground', className)} {...props} />
}
