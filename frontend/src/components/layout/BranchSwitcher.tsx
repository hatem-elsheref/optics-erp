import { useTranslation } from 'react-i18next'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/lib/session'

/** Nothing to choose with one branch. */
export function BranchSwitcher() {
  const { t } = useTranslation()
  const { me, activeBranch, switchBranch } = useAuth()

  if (me.branches.length < 2) return null

  return (
    <Select value={activeBranch?.id ?? ''} onValueChange={switchBranch}>
      <SelectTrigger aria-label={t('shell.branch')} className="w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {me.branches.map((branch) => (
          <SelectItem key={branch.id} value={branch.id}>
            {branch.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
