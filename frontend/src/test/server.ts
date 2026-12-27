import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

export const url = (path: string) => `http://test.optics.test${path}`

/**
 * Tests add their handlers with `server.use(...)`; a request nobody handles fails the test. The exceptions: the home
 * screen's summary, which every signed-in test lands on (by default a shop with nothing to show), and the password
 * requests the staff screen counts on its tab (by default none).
 */
export const server = setupServer(
  http.get(url('/api/password-requests'), () =>
    HttpResponse.json({
      data: [],
      meta: { current_page: 1, per_page: 10, total: 0, last_page: 1, from: null, to: null },
    }),
  ),
  http.get(url('/api/dashboard'), () =>
    HttpResponse.json({ data: { tenant: { name: 'محل', status: 'active', trial_ends_at: null }, attention: [] } }),
  ),
)
