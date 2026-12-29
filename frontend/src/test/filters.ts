import { screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

import ar from '@/i18n/ar.json'

/** The toolbar's "Filters" button (its name carries the count of set filters: "تصفية (2)"). */
export const filtersButton = (): HTMLElement =>
  screen.getByRole('button', { name: new RegExp(`^${ar.list.filters}( \\(\\d+\\))?$`) })

/** Opens the toolbar's "Filters" popover (the filters used less often) and gives it back. */
export async function moreFilters(user: UserEvent): Promise<HTMLElement> {
  await user.click(filtersButton())
  return screen.findByRole('dialog', { name: ar.list.moreFilters })
}
