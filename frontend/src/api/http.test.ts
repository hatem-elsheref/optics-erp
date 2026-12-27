import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import i18n from '@/i18n'
import { branchStore } from '@/lib/branchStore'
import { server, url } from '@/test/server'

import {
  ApiError,
  apiBlob,
  apiDownload,
  apiJson,
  apiUpload,
  fileNameOf,
  onTenantSuspended,
  onUnauthorized,
} from './http'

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
  it('sends X-Branch-Id only when given a branch', async () => {
    const requests = record()
    branchStore.set('01OTHER')

    await apiJson('/api/branches')
    await apiJson('/api/stock', { branchId: '01BRANCH' })

    expect(requests[0]!.headers.get('X-Branch-Id')).toBeNull()
    expect(requests[1]!.headers.get('X-Branch-Id')).toBe('01BRANCH')
  })

  it('keeps the branch a request was made for when the active one changes before it is sent', async () => {
    const requests = record()
    branchStore.set('A')

    // A write waits for the CSRF cookie, so the store changes before the request leaves.
    const saving = apiJson('/api/stock', { body: {}, branchId: branchStore.get()! })
    branchStore.set('B')
    await saving

    expect(requests[1]!.headers.get('X-Branch-Id')).toBe('A')
  })

  it('gives the wait of a 429 in seconds', async () => {
    server.use(
      http.get(url('/api/thing'), () =>
        HttpResponse.json({ message: 'x', errors: {} }, { status: 429, headers: { 'Retry-After': '42' } }),
      ),
    )
    await expect(apiJson('/api/thing')).rejects.toMatchObject({ status: 429, retryAfter: 42 })

    refuse(429, { message: 'x', errors: {} })
    await expect(apiJson('/api/thing')).rejects.toMatchObject({ status: 429, retryAfter: undefined })
  })

  it('throws ApiError with status 0 when the server cannot be reached', async () => {
    server.use(http.get(url('/api/thing'), () => HttpResponse.error()))

    for (const call of [apiJson('/api/thing'), apiBlob('/api/thing')]) {
      await expect(call).rejects.toMatchObject({
        name: 'ApiError',
        status: 0,
        errors: { request: [{ code: 'network', params: {} }] },
      })
    }
  })

  it('leaves a cancelled request as an abort', async () => {
    record()
    const controller = new AbortController()
    controller.abort()

    await expect(apiJson('/api/thing', { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('throws ApiError when a successful answer is not JSON', async () => {
    server.use(http.get(url('/api/thing'), () => new HttpResponse('<h1>portal</h1>', { status: 200 })))

    await expect(apiJson('/api/thing')).rejects.toMatchObject({ name: 'ApiError', status: 200, errors: {} })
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

  it('sends the token the server set last, as it does when signing in', async () => {
    const requests = record()

    await apiJson('/api/auth/login', { body: {} })
    // Laravel sends a new cookie with the answer that rotates the token.
    document.cookie = 'XSRF-TOKEN=rotated'
    await apiJson('/api/thing', { body: {} })

    expect(paths(requests).filter((path) => path.includes('csrf'))).toHaveLength(1)
    expect(requests.at(-1)!.headers.get('X-XSRF-TOKEN')).toBe('rotated')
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

    const blob = await apiBlob('/api/export', { branchId: '01BRANCH' })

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

describe('apiDownload', () => {
  it('returns the file and the name the server gives it', async () => {
    server.use(
      http.get(url('/api/users/export'), ({ request }) => {
        expect(request.credentials).toBe('include')
        return new HttpResponse('a,b', { headers: { 'Content-Disposition': 'attachment; filename="users-2026.csv"' } })
      }),
    )

    const { blob, filename } = await apiDownload('/api/users/export?q=x', { fallbackName: 'x.csv' })

    expect(await blob.text()).toBe('a,b')
    expect(filename).toBe('users-2026.csv')
  })

  it('reads the encoded name first, and falls back without one', () => {
    expect(fileNameOf("attachment; filename=a.csv; filename*=UTF-8''%D8%B3.csv", 'x')).toBe('س.csv')
    expect(fileNameOf('attachment', 'x.csv')).toBe('x.csv')
    expect(fileNameOf(null, 'x.csv')).toBe('x.csv')
  })
})
