/** Who is signed in, for every screen. `RequireAuth` provides it; `useAuth()` reads it. */
import { useQuery } from '@tanstack/react-query'
import { createContext, useContext } from 'react'

import { apiJson } from '@/api/http'
import { queryKeys } from '@/api/queryKeys'

import type { BranchKind } from './branches'
import { branchStore } from './branchStore'

export type Branch = { id: string; code: string; name: string; kind: BranchKind }

/** `GET /api/auth/me` (backend `MeResource`). `permissions` is the final list: an owner's is spelled out. */
export type Me = {
  id: string
  name: string
  phone: string | null
  username: string | null
  locale: 'ar' | 'en'
  role: { id: string; slug: string; name: string }
  permissions: string[]
  /** A temporary password (set by a manager, or a new account): nothing opens until they choose their own. */
  must_change_password: boolean
  /** The active branches this person may work in. */
  branches: Branch[]
  tenant: {
    name: string
    status: 'trial' | 'active' | 'suspended'
    trial_ends_at: string | null
    max_branches: number
    max_users: number
  }
}

/** A new `me` from the server: the active branch must be one it allows. */
export function loadBranch(me: Me): void {
  branchStore.load(
    me.id,
    me.branches.map((branch) => branch.id),
  )
}

export const useMe = () =>
  useQuery({
    queryKey: queryKeys.auth.me(),
    queryFn: async ({ signal }) => {
      const { data } = await apiJson<{ data: Me }>('/api/auth/me', { signal })
      loadBranch(data)
      return data
    },
  })

/** Whether the person has the permission, or any one of a list (as a backend policy that takes either). */
export const canAny = (can: Auth['can'], permission: string | readonly string[]) => [permission].flat().some(can)

export type Auth = {
  me: Me
  can: (permission: string) => boolean
  activeBranch: Branch | null
  switchBranch: (id: string) => void
  /** The shop is read-only: suspended, or its trial is over. */
  suspended: boolean
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (auth === null) throw new Error('useAuth() needs <RequireAuth> above it')
  return auth
}
