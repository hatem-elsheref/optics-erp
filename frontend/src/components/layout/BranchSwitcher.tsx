import { CheckIcon, ChevronsUpDownIcon, StoreIcon, WarehouseIcon } from 'lucide-react'
import { Select as SelectPrimitive } from 'radix-ui'
import { useTranslation } from 'react-i18next'

import { panelClass } from '@/components/ui/control'
import { Hint } from '@/components/ui/tooltip'
import type { BranchKind } from '@/lib/branches'
import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

// Lit in teal: the active branch is the one live thing at the foot of the sidebar (the signature card).
const card = cn(
  'flex w-full items-center gap-3 rounded-xl border border-(--side-card-edge) bg-(--side-card) p-2.5 text-start transition-colors',
  'outline-none',
)

/** A warehouse's icon says so to a screen reader; a shop is the usual case and says nothing. */
export function BranchIcon({ kind, className }: { kind: BranchKind | undefined; className: string }) {
  const { t } = useTranslation()
  return kind === 'warehouse' ? (
    <>
      <WarehouseIcon aria-hidden className={className} strokeWidth={2} />
      <span className="sr-only">{t('branches.kinds.warehouse')}</span>
    </>
  ) : (
    <StoreIcon aria-hidden className={className} strokeWidth={2} />
  )
}

function Tile({ kind }: { kind: BranchKind | undefined }) {
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-(--side-tile) text-(--side-tile-ink)">
      <BranchIcon kind={kind} className="size-[18px]" />
    </span>
  )
}

/**
 * The branch card at the foot of the sidebar: the active branch is always in sight, and switching happens here.
 * With one branch it is a plain card (nothing to choose). `collapsed` is the icon rail.
 */
export function BranchSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { t, i18n } = useTranslation()
  const { me, activeBranch, switchBranch } = useAuth()
  const name = activeBranch?.name ?? '—'
  const tipSide = i18n.dir() === 'rtl' ? 'left' : 'right'

  if (me.branches.length < 2) {
    return (
      <Hint label={name} side={tipSide} disabled={!collapsed}>
        <div className={cn(card, collapsed && 'justify-center border-transparent bg-transparent p-1.5')}>
          <Tile kind={activeBranch?.kind} />
          <span className={cn('min-w-0 flex-1 leading-tight', collapsed && 'sr-only')}>
            <span className="block truncate text-sm font-bold">{name}</span>
            <span className="mt-0.5 block text-xs text-(--side-muted)">{t('shell.yourBranch')}</span>
          </span>
        </div>
      </Hint>
    )
  }

  return (
    <SelectPrimitive.Root value={activeBranch?.id ?? ''} onValueChange={switchBranch}>
      <Hint label={name} side={tipSide} disabled={!collapsed}>
        <SelectPrimitive.Trigger
          aria-label={t('shell.branch')}
          className={cn(
            card,
            'hover:bg-(--side-card-hover) data-[state=open]:bg-(--side-card-hover)',
            collapsed && 'justify-center border-transparent bg-transparent p-1.5',
          )}
        >
          <Tile kind={activeBranch?.kind} />
          <span className={cn('min-w-0 flex-1 leading-tight', collapsed && 'sr-only')}>
            <span className="block truncate text-sm font-bold">{name}</span>
            <span className="mt-0.5 block text-xs text-(--side-muted)">{t('shell.switchBranch')}</span>
          </span>
          {!collapsed && <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-(--side-muted)" />}
        </SelectPrimitive.Trigger>
      </Hint>
      <BranchOptions side={collapsed ? (tipSide === 'left' ? 'left' : 'right') : 'top'} />
    </SelectPrimitive.Root>
  )
}

type Side = 'top' | 'right' | 'bottom' | 'left'

/** The branches to pick from, in a panel as wide as its trigger. Shared by the card and the phone header line. */
export function BranchOptions({ side, align }: { side: Side; align?: 'start' | 'center' | 'end' }) {
  const { me } = useAuth()
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position="popper"
        side={side}
        align={align}
        sideOffset={8}
        collisionPadding={12}
        className={cn(panelClass, 'w-(--radix-select-trigger-width) min-w-56')}
      >
        <SelectPrimitive.Viewport className="max-h-72 p-1">
          {me.branches.map((branch) => (
            <SelectPrimitive.Item
              key={branch.id}
              value={branch.id}
              className="relative flex min-h-10 cursor-default items-center rounded-lg ps-3 pe-9 text-sm font-medium outline-none select-none focus:bg-accent data-[state=checked]:font-bold data-[state=checked]:text-primary"
            >
              <SelectPrimitive.ItemText>{branch.name}</SelectPrimitive.ItemText>
              {branch.kind === 'warehouse' && (
                <BranchIcon kind="warehouse" className="ms-2 size-4 shrink-0 text-muted-foreground" />
              )}
              <SelectPrimitive.ItemIndicator className="absolute end-3">
                <CheckIcon aria-hidden className="size-4" />
              </SelectPrimitive.ItemIndicator>
            </SelectPrimitive.Item>
          ))}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}
