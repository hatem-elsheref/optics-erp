import { setupServer } from 'msw/node'

/** Tests add their handlers with `server.use(...)`; a request nobody handles fails the test. */
export const server = setupServer()

export const url = (path: string) => `http://test.optics.test${path}`
