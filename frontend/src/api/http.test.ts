import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import i18n from '@/i18n'
import { branchStore } from '@/lib/branchStore'
import { server, url } from '@/test/server'

import { ApiError, apiBlob, apiJson, apiUpload, onTenantSuspended, onUnauthorized } from './http'

/** Records every request and answers `{data: 'ok'}`; the CSRF route sets the cookie as Laravel would. */
function record() {
  const requests: Request[] = []
  let token = 0
  server.use(
    http.get(url('/sanctum/csrf-cookie'), ({ request }) => {
      requests.push(request)
      document.cookie = `XSRF-TOKEN=token-${++token}%3D`
      return new HttpResponse(null, { status: 204 })
    }),
    http.all(url('/api/*'), ({ request }) => {
      requests.push(request.clone())
      return HttpResponse.json({ data: 'ok' })
    }),
  )
  return requests
}

const paths = (requests: Request[]) => requests.map((r) => `${r.method} ${new URL(r.url).pathname}`)

const refuse = (status: number, body: Record<string, unknown>) =>
  server.use(http.get(url('/api/thing'), () => HttpResponse.json(body, { status })))

describe('apiJson', () => {
  it('sends X-Branch-Id only for branch-scoped calls', async () => {
    const requests = record()
    branchStore.set('01BRANCH')

    await apiJson('/api/branches')
    await apiJson('/api/stock', { branchScoped: true })

    expect(requests[0]!.headers.get('X-Branch-Id')).toBeNull()
    expect(requests[1]!.headers.get('X-Branch-Id')).toBe('01BRANCH')
  })

  it('sends Accept and the current language', async () => {
    const requests = record()

    await apiJson('/api/branches')
    await i18n.changeLanguage('en')
    await apiJson('/api/branches')

    expect(requests[0]!.headers.get('Accept')).toBe('application/json')
    expect(requests.map((r) => r.headers.get('Accept-Language'))).toEqual(['ar', 'en'])
    expect(requests[0]!.credentials).toBe('include')
  })

  it('fetches the CSRF cookie before the first write', async () => {
    const requests = record()

    await apiJson('/api/branches')
    await Promise.all([apiJson('/api/branches', { body: { name: 'a' } }), apiJson('/api/roles', { method: 'DELETE' })])
    await apiJson('/api/roles', { method: 'PUT', body: {} })

    expect(paths(requests).slice(0, 2)).toEqual(['GET /api/branches', 'GET /sanctum/csrf-cookie'])
    expect(paths(requests).filter((p) => p.includes('csrf'))).toHaveLength(1)
    expect(requests[0]!.headers.get('X-XSRF-TOKEN')).toBeNull()
    expect(requests.slice(2).map((r) => r.headers.get('X-XSRF-TOKEN'))).toEqual(['token-1=', 'token-1=', 'token-1='])
    expect(await requests.find((r) => r.url.endsWith('/api/branches') && r.method === 'POST')!.json()).toEqual({
      name: 'a',
    })
  })

  it('takes a fresh CSRF cookie and repeats a write once on 419', async () => {
    const requests = record()
    let refused = 0
    server.use(
      http.post(url('/api/branches'), () => {
        if (refused++ > 0) return HttpResponse.json({ data: 'saved' })
        return HttpResponse.json({ message: 'no', errors: {} }, { status: 419 })
      }),
    )

    await expect(apiJson('/api/branches', { body: {} })).resolves.toEqual({ data: 'saved' })
    expect(paths(requests).filter((p) => p.includes('csrf'))).toHaveLength(2)
  })

  it('tries the CSRF cookie again after it failed', async () => {
    record()
    server.use(http.get(url('/sanctum/csrf-cookie'), () => new HttpResponse(null, { status: 500 }), { once: true }))

    await expect(apiJson('/api/branches', { body: {} })).rejects.toMatchObject({ status: 500 })
    await expect(apiJson('/api/branches', { body: {} })).resolves.toEqual({ data: 'ok' })
  })

  it('returns undefined for 204', async () => {
    server.use(http.get(url('/api/thing'), () => new HttpResponse(null, { status: 204 })))

    await expect(apiJson('/api/thing')).resolves.toBeUndefined()
  })

  it('parses the error envelope into ApiError', async () => {
    const errors = { name: [{ code: 'max', params: { max: 255 } }] }
    refuse(422, { message: 'The given data was invalid.', errors })

    const error = await apiJson('/api/thing').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 422, message: 'The given data was invalid.', errors })
  })

  it('still throws ApiError when the answer is not JSON', async () => {
    server.use(http.get(url('/api/thing'), () => new HttpResponse('<h1>boom</h1>', { status: 500 })))

    await expect(apiJson('/api/thing')).rejects.toMatchObject({ name: 'ApiError', status: 500, errors: {} })
  })

  it('emits events for 401 and 402 until unsubscribed', async () => {
    const unauthorized = vi.fn()
    const suspended = vi.fn()
    const offs = [onUnauthorized(unauthorized), onTenantSuspended(suspended)]

    refuse(401, { message: 'x', errors: {} })
    await apiJson('/api/thing').catch(() => {})
    refuse(402, { message: 'x', errors: {} })
    await apiJson('/api/thing').catch(() => {})
    expect(unauthorized).toHaveBeenCalledTimes(1)
    expect(suspended).toHaveBeenCalledTimes(1)

    offs.forEach((off) => off())
    await apiJson('/api/thing').catch(() => {})
    expect(suspended).toHaveBeenCalledTimes(1)
  })
})

describe('apiBlob and apiUpload', () => {
  it('downloads a blob with the same headers and errors', async () => {
    const requests = record()
    branchStore.set('01BRANCH')

    const blob = await apiBlob('/api/export', { branchScoped: true })

    expect(await blob.text()).toBe('{"data":"ok"}')
    expect(requests[0]!.headers.get('X-Branch-Id')).toBe('01BRANCH')

    refuse(403, { message: 'x', errors: {} })
    await expect(apiBlob('/api/thing')).rejects.toMatchObject({ status: 403 })
  })

  it('uploads a form with the CSRF token and the browser-made content type', async () => {
    const requests = record()
    const form = new FormData()
    form.set('name', 'logo')

    await apiUpload('/api/logo', form)

    const upload = requests[1]!
    expect(upload.method).toBe('POST')
    expect(upload.headers.get('X-XSRF-TOKEN')).toBe('token-1=')
    expect(upload.headers.get('Content-Type')).toMatch(/^multipart\/form-data; boundary=/)
  })
})
