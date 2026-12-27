import { useAuth } from '@/lib/session'

import { BranchSwitcher } from './BranchSwitcher'
import { LanguageToggle } from './LanguageToggle'
import { UserMenu } from './UserMenu'

export function Header() {
  const { me } = useAuth()

  return (
    <header className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2">
      <p className="me-auto font-bold">{me.tenant.name}</p>
      <BranchSwitcher />
      <LanguageToggle />
      <UserMenu />
    </header>
  )
}
