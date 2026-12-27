import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

export const url = (path: string) => `http://test.optics.test${path}`

/**
 * Tests add their handlers with `server.use(...)`; a request nobody handles fails the test. The one exception is the
 * home screen's summary, which every signed-in test lands on: by default a shop with nothing to show.
 */
export const server = setupServer(
  http.get(url('/api/dashboard'), () =>
    HttpResponse.json({ data: { tenant: { name: 'محل', status: 'active', trial_ends_at: null }, attention: [] } }),
  ),
)
