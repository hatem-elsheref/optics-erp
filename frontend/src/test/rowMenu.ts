import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

import ar from '@/i18n/ar.json'

const prefix = ar.list.rowActions.split('{{')[0]!.trim()

/** The ⋮ button of a table row, or null when the row has no actions. */
export const rowMenuButton = (row: HTMLElement) =>
  within(row)
    .queryAllByRole('button')
    .find((button) => button.getAttribute('aria-label')?.startsWith(prefix)) ?? null

/** Opens a row's ⋮ menu and returns the names of its items. */
export async function rowMenu(user: UserEvent, row: HTMLElement): Promise<string[]> {
  const trigger = rowMenuButton(row)
  if (!trigger) return []
  await user.click(trigger)
  const menu = await screen.findByRole('menu')
  const names = within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent ?? '')
  await user.keyboard('{Escape}')
  return names
}

/** Picks an item from a row's ⋮ menu. Returns the ⋮ button, which gets the focus back. */
export async function rowAction(user: UserEvent, row: HTMLElement, name: string): Promise<HTMLElement> {
  const trigger = rowMenuButton(row)
  if (!trigger) throw new Error('This row has no actions')
  await user.click(trigger)
  await user.click(await screen.findByRole('menuitem', { name }))
  return trigger
}
