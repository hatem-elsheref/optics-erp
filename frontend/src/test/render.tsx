import { render, type RenderOptions } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement, ReactNode } from 'react'
import { MemoryRouter } from 'react-router'

import { createQueryClient } from '@/api/queryClient'
import { Providers } from '@/Providers'

/** Renders a screen as the app does: fresh query cache, router at `route`, toasts. */
export function renderApp(ui: ReactElement, { route = '/', ...options }: { route?: string } & RenderOptions = {}) {
  const client = createQueryClient()
  // A test should see a failure at once, not after retries.
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } })

  const wrapper = ({ children }: { children: ReactNode }) => (
    <Providers client={client}>
      <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
    </Providers>
  )

  return { user: userEvent.setup(), client, ...render(ui, { wrapper, ...options }) }
}
