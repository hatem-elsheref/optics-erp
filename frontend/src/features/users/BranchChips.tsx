import type { User } from './api'

/** How many chips before "+N". */
const SHOWN = 2

/** A person's branches as chips, the rest folded into "+N" (named in its title). */
export function BranchChips({ branches }: { branches: User['branches'] }) {
  if (branches.length === 0) return <span className="text-muted-foreground">—</span>
  const rest = branches.slice(SHOWN)
  return (
    <ul className="flex flex-wrap items-center gap-1">
      {branches.slice(0, SHOWN).map((branch) => (
        <li key={branch.id} className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
          {branch.name}
        </li>
      ))}
      {rest.length > 0 && (
        <li
          title={rest.map((branch) => branch.name).join('، ')}
          className="rounded-md px-1.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums"
        >
          <span dir="ltr">+{rest.length}</span>
        </li>
      )}
    </ul>
  )
}
