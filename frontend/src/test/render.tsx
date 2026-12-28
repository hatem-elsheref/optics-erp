import { render, type RenderOptions } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { createQueryClient } from '@/api/queryClient'
import { Providers } from '@/Providers'

type Route = string | { pathname: string; state: unknown }

/**
 * Renders a screen as the app does: fresh query cache, a data router (as `App`'s, so `useBlocker` works) at `route`,
 * toasts.
 *
 * The returned `rerender` is Testing Library's own: `rerender(ui)` draws `ui` bare, without the Providers and the router
 * wrapped here. Render again, or move with `router.navigate`, instead.
 */
export function renderApp(ui: ReactElement, { route = '/', ...options }: { route?: Route } & RenderOptions = {}) {
  const client = createQueryClient()
  // A test should see a failure at once, not after retries.
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } })
  const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [route] })

  return {
    user: userEvent.setup(),
    client,
    router,
    ...render(
      <Providers client={client}>
        <RouterProvider router={router} />
      </Providers>,
      options,
    ),
  }
}
