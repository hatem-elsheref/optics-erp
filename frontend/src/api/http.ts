import i18n from '@/i18n'
import { branchStore } from '@/lib/branchStore'

/** The only file that calls `fetch`. */

export type FieldError = { code: string; params: Record<string, unknown> }

export class ApiError extends Error {
  override readonly name = 'ApiError'
  readonly status: number
  readonly errors: Record<string, FieldError[]>

  constructor(status: number, message: string, errors: Record<string, FieldError[]> = {}) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

function channel() {
  const listeners = new Set<() => void>()
  return {
    on(listener: () => void): () => void {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    emit: () => listeners.forEach((listener) => listener()),
  }
}

const unauthorized = channel()
const tenantSuspended = channel()

/** 401: the session is gone. Returns the unsubscribe function. */
export const onUnauthorized = unauthorized.on
/** 402: the shop is suspended (reads still work, writes are refused). Returns the unsubscribe function. */
export const onTenantSuspended = tenantSuspended.on

let csrf: Promise<void> | null = null

/** For tests: forget that the CSRF cookie was fetched. */
export const resetHttpState = () => {
  csrf = null
}

type CommonInit = { signal?: AbortSignal; branchScoped?: boolean }
export type JsonInit = CommonInit & { method?: string; body?: unknown }
export type UploadInit = CommonInit & { method?: 'POST' | 'PUT' | 'PATCH' }

type Call = CommonInit & { method: string; body?: BodyInit; json?: boolean }

function ensureCsrfCookie(): Promise<void> {
  csrf ??= send('/sanctum/csrf-cookie', { method: 'GET' }).then(
    () => undefined,
    (error: unknown) => {
      csrf = null
      throw error
    },
  )
  return csrf
}

function xsrfToken(): string | null {
  const match = /(?:^|;\s*)XSRF-TOKEN=([^;]*)/.exec(document.cookie)
  return match ? decodeURIComponent(match[1]!) : null
}

function headersFor({ method, json, branchScoped }: Call): Headers {
  const headers = new Headers({ Accept: 'application/json', 'Accept-Language': i18n.language })
  if (json) headers.set('Content-Type', 'application/json')

  const token = method === 'GET' ? null : xsrfToken()
  if (token !== null) headers.set('X-XSRF-TOKEN', token)

  const branch = branchScoped ? branchStore.get() : null
  if (branch !== null) headers.set('X-Branch-Id', branch)

  return headers
}

async function failure(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as Partial<Pick<ApiError, 'message' | 'errors'>> | null
  return new ApiError(response.status, body?.message ?? response.statusText, body?.errors ?? {})
}

async function send(path: string, call: Call, retried = false): Promise<Response> {
  const isWrite = call.method !== 'GET'
  if (isWrite) await ensureCsrfCookie()

  const response = await fetch(path, {
    method: call.method,
    headers: headersFor(call),
    body: call.body,
    signal: call.signal,
    credentials: 'include',
    cache: 'no-store',
  })
  if (response.ok) return response

  // A stale token is refused before anything runs, so the write is safe to repeat once with a new one.
  if (response.status === 419 && isWrite) {
    csrf = null
    if (!retried) return send(path, call, true)
  }
  if (response.status === 401) unauthorized.emit()
  if (response.status === 402) tenantSuspended.emit()

  throw await failure(response)
}

async function json<T>(response: Response): Promise<T> {
  return (response.status === 204 ? undefined : await response.json()) as T
}

/** JSON in and out. Sends POST when there is a body and no method is given. Returns the whole `{data, meta}`. */
export async function apiJson<T>(path: string, init: JsonInit = {}): Promise<T> {
  const hasBody = init.body !== undefined
  const call: Call = {
    method: (init.method ?? (hasBody ? 'POST' : 'GET')).toUpperCase(),
    body: hasBody ? JSON.stringify(init.body) : undefined,
    json: hasBody,
    signal: init.signal,
    branchScoped: init.branchScoped,
  }
  return json<T>(await send(path, call))
}

/** Downloads. */
export async function apiBlob(path: string, init: CommonInit = {}): Promise<Blob> {
  const response = await send(path, { ...init, method: 'GET' })
  return response.blob()
}

/** Multipart. The browser writes Content-Type and its boundary. */
export async function apiUpload<T>(path: string, form: FormData, init: UploadInit = {}): Promise<T> {
  return json<T>(await send(path, { ...init, method: init.method ?? 'POST', body: form }))
}
