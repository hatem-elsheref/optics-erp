import { ChevronDownIcon, StoreIcon } from 'lucide-react'
import { Select as SelectPrimitive } from 'radix-ui'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/lib/session'
import { cn } from '@/lib/utils'

import { BranchOptions } from './BranchSwitcher'

const line = 'flex max-w-full min-w-0 items-center gap-1 text-xs font-semibold text-primary'

/**
 * Below the page title when there is no sidebar: the active branch stays in sight, and with two or more branches the
 * line is the switcher (the same choice as the sidebar card).
 */
export function BranchLine() {
  const { t } = useTranslation()
  const { me, activeBranch, switchBranch } = useAuth()
  const name = activeBranch?.name ?? '—'

  const label = (
    <>
      <StoreIcon aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
      <bdi className="min-w-0 truncate">{name}</bdi>
    </>
  )

  if (me.branches.length < 2) {
    return (
      <p className={line}>
        <span className="sr-only">{t('shell.yourBranch')}: </span>
        {label}
      </p>
    )
  }

  return (
    <SelectPrimitive.Root value={activeBranch?.id ?? ''} onValueChange={switchBranch}>
      <SelectPrimitive.Trigger
        aria-label={t('shell.branch')}
        className={cn(
          line,
          '-mx-1 -my-0.5 rounded-md px-1 py-0.5 outline-none hover:bg-primary/10 data-[state=open]:bg-primary/12',
          'focus-visible:outline-2 focus-visible:outline-ring',
        )}
      >
        {label}
        <ChevronDownIcon aria-hidden className="size-3.5 shrink-0 opacity-80" />
      </SelectPrimitive.Trigger>
      <BranchOptions side="bottom" align="start" />
    </SelectPrimitive.Root>
  )
}
