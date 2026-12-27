import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/** The app's Select (a button) or Combobox (an input) named `label`, inside `scope`. */
export function picker(label: string, scope: HTMLElement = document.body): HTMLElement {
  const inside = within(scope)
  return inside.queryByRole('combobox', { name: label }) ?? inside.getByRole('button', { name: label })
}

/** The open panel's option whose label is `name` (a hint may follow it). */
export async function option(name: string): Promise<HTMLElement> {
  const options = await screen.findAllByRole('option')
  const found = options.find((item) => item.querySelector('[data-option-label]')?.textContent?.trim() === name)
  if (!found) throw new Error(`No option "${name}" in: ${options.map((item) => item.textContent).join(' | ')}`)
  return found
}

/** Opens a Select or Combobox and picks an option. */
export async function pick(user: UserEvent, label: string, name: string, scope?: HTMLElement) {
  await user.click(picker(label, scope))
  await user.click(await option(name))
}
