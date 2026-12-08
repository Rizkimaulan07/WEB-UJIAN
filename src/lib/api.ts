import { noteServerTime } from '@/lib/server-clock'

interface ApiErrorBody {
  message?: string
  code?: string
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, message: string, code = 'request_error') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

export function apiErrorMessage(error: unknown) {
  if (isApiError(error)) return error.message
  if (error instanceof Error) return error.message
  return 'Terjadi kesalahan. Coba lagi.'
}

export async function apiRequest<T>(
  pathname: string,
  options: ApiOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (options.body !== undefined) headers['content-type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(pathname, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(
      0,
      'Tidak dapat terhubung ke server ujian. Periksa koneksi internet.',
      'network_error',
    )
  }

  const text = await response.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const body = (data ?? {}) as ApiErrorBody
    throw new ApiError(
      response.status,
      body.message ?? `Permintaan gagal (${response.status}).`,
      body.code ?? 'request_error',
    )
  }

  if (data && typeof data === 'object' && 'serverTime' in data) {
    noteServerTime(Number((data as { serverTime: number }).serverTime))
  }

  return data as T
}

export function apiGet<T>(pathname: string, signal?: AbortSignal) {
  return apiRequest<T>(pathname, { signal })
}

export function apiPost<T>(pathname: string, body?: unknown) {
  return apiRequest<T>(pathname, { method: 'POST', body: body ?? {} })
}

export function apiPatch<T>(pathname: string, body: unknown) {
  return apiRequest<T>(pathname, { method: 'PATCH', body })
}

export function apiDelete<T>(pathname: string) {
  return apiRequest<T>(pathname, { method: 'DELETE' })
}

export function attemptPath(key: string) {
  return `/api/attempts/${encodeURIComponent(key)}`
}
