import i18n from '@/i18n'

/** The only file that calls `fetch`. */

export type FieldError = { code: string; params: Record<string, unknown> }

/** Every failed request, except one cancelled through its `signal`. Status 0: the server could not be reached. */
export class ApiError extends Error {
  override readonly name = 'ApiError'
  readonly status: number
  readonly errors: Record<string, FieldError[]>
  /** Seconds to wait, from a 429's Retry-After. */
  readonly retryAfter?: number

  constructor(status: number, message: string, errors: Record<string, FieldError[]> = {}, retryAfter?: number) {
    super(message)
    this.status = status
    this.errors = errors
    this.retryAfter = retryAfter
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
const passwordChangeRequired = channel()

/** 401: the session is gone. Returns the unsubscribe function. */
export const onUnauthorized = unauthorized.on
/** 402: the shop is suspended (reads still work, writes are refused). Returns the unsubscribe function. */
export const onTenantSuspended = tenantSuspended.on
/** 403 `password_change_required`: the person must choose a new password before anything else. */
export const onPasswordChangeRequired = passwordChangeRequired.on

let csrf: Promise<void> | null = null

/** For tests: forget that the CSRF cookie was fetched. */
export const resetHttpState = () => {
  csrf = null
}

/** `branchId` is sent as X-Branch-Id. Pass the id the query key was built with, never a later read of the store. */
type CommonInit = { signal?: AbortSignal; branchId?: string }
export type JsonInit = CommonInit & { method?: string; body?: unknown }
export type UploadInit = CommonInit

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

function headersFor({ method, json, branchId }: Call): Headers {
  const headers = new Headers({ Accept: 'application/json', 'Accept-Language': i18n.language })
  if (json) headers.set('Content-Type', 'application/json')

  const token = method === 'GET' ? null : xsrfToken()
  if (token !== null) headers.set('X-XSRF-TOKEN', token)

  if (branchId !== undefined) headers.set('X-Branch-Id', branchId)

  return headers
}

async function failure(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as Partial<Pick<ApiError, 'message' | 'errors'>> | null
  const wait = response.status === 429 ? Number.parseInt(response.headers.get('Retry-After') ?? '', 10) : NaN
  return new ApiError(
    response.status,
    body?.message ?? response.statusText,
    body?.errors ?? {},
    Number.isNaN(wait) ? undefined : wait,
  )
}

/** What `fetch` or reading a body threw, as an ApiError. A cancelled request stays an AbortError. */
function broken(error: unknown, status: number): unknown {
  if (error instanceof DOMException && error.name === 'AbortError') return error
  // A body that is not what was promised (a captive portal's page, say).
  if (error instanceof SyntaxError) return new ApiError(status, error.message)
  const message = error instanceof Error ? error.message : String(error)
  return new ApiError(0, message, { request: [{ code: 'network', params: {} }] })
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
  }).catch((error: unknown) => {
    throw broken(error, 0)
  })
  if (response.ok) return response

  // A stale token is refused before anything runs, so the write is safe to repeat once with a new one.
  if (response.status === 419 && isWrite) {
    csrf = null
    if (!retried) return send(path, call, true)
  }
  if (response.status === 401) unauthorized.emit()
  if (response.status === 402) tenantSuspended.emit()

  const error = await failure(response)
  // The house envelope: `errors.auth[0].code`, not a top-level code.
  if (response.status === 403 && error.errors.auth?.[0]?.code === 'password_change_required') {
    passwordChangeRequired.emit()
  }
  throw error
}

async function json<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T
  try {
    return (await response.json()) as T
  } catch (error) {
    throw broken(error, response.status)
  }
}

/** JSON in and out. Sends POST when there is a body and no method is given. Returns the whole `{data, meta}`. */
export async function apiJson<T>(path: string, init: JsonInit = {}): Promise<T> {
  const hasBody = init.body !== undefined
  const call: Call = {
    method: (init.method ?? (hasBody ? 'POST' : 'GET')).toUpperCase(),
    body: hasBody ? JSON.stringify(init.body) : undefined,
    json: hasBody,
    signal: init.signal,
    branchId: init.branchId,
  }
  return json<T>(await send(path, call))
}

/** Downloads. */
export async function apiBlob(path: string, init: CommonInit = {}): Promise<Blob> {
  const response = await send(path, { ...init, method: 'GET' })
  return response.blob().catch((error: unknown) => {
    throw broken(error, response.status)
  })
}

/** The file name a download's Content-Disposition gives (`filename*=UTF-8''…` first), else `fallback`. */
export function fileNameOf(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback
  const encoded = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(disposition)
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1]!.trim().replace(/^"|"$/g, ''))
    } catch {
      // Falls through to the plain name.
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/.exec(disposition)
  return plain?.[1]?.trim() || fallback
}

/** A file to save (an export): its bytes and the name the server gave it. Errors come back as the JSON envelope. */
export async function apiDownload(
  path: string,
  { fallbackName = 'download', ...init }: CommonInit & { fallbackName?: string } = {},
): Promise<{ blob: Blob; filename: string }> {
  const response = await send(path, { ...init, method: 'GET' })
  const blob = await response.blob().catch((error: unknown) => {
    throw broken(error, response.status)
  })
  return { blob, filename: fileNameOf(response.headers.get('Content-Disposition'), fallbackName) }
}

/**
 * Multipart, always POST: PHP does not read a multipart PUT or PATCH. For an update, add `_method` = `PUT` to the form.
 * The browser writes Content-Type and its boundary.
 */
export async function apiUpload<T>(path: string, form: FormData, init: UploadInit = {}): Promise<T> {
  return json<T>(await send(path, { ...init, method: 'POST', body: form }))
}
