import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'

import i18n from '@/i18n'

import { patchPages } from './patchPages'

/** Whether the switch is on or off, and the person's or branch's name for the toast. */
export type ActiveSwitch = { id: string; active: boolean; name: string; undo?: boolean }

/**
 * Switches `is_active` on every cached page under `key` before the server answers, and gives back a function that
 * puts every page as it was (on failure; the error toasts by itself).
 */
export async function switchActiveAhead(client: QueryClient, key: QueryKey, { id, active }: ActiveSwitch) {
  await client.cancelQueries({ queryKey: key })
  const before = client.getQueriesData({ queryKey: key })
  patchPages<{ id: string; is_active: boolean }>(client, key, (rows) =>
    rows.map((row) => (row.id === id ? { ...row, is_active: active } : row)),
  )
  return () => before.forEach(([queryKey, data]) => client.setQueryData(queryKey, data))
}

/**
 * After a switch: switching off says so with an Undo that switches it back (once: the undo itself offers none);
 * switching on is a plain "saved".
 */
export function toastSwitch(change: ActiveSwitch, undo: (change: ActiveSwitch) => void, offMessage: string) {
  if (change.active || change.undo) {
    toast.success(i18n.t(change.undo ? 'common.undone' : 'common.saved'))
    return
  }
  toast.success(offMessage, {
    duration: 8000,
    action: { label: i18n.t('common.undo'), onClick: () => undo({ ...change, active: true, undo: true }) },
  })
}
