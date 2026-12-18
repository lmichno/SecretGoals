import { reportError, reportEvent } from '../faro'

const DEFAULT_TIMEOUT_MS = 15_000
const GET_RETRY_DELAYS_MS = [400, 1000] as const
const RETRYABLE_STATUSES = new Set([502, 503, 504])

const TIMEOUT_ERROR_MESSAGE =
  'Serwer zbyt długo nie odpowiada. Sprawdź połączenie i spróbuj ponownie.'
const NETWORK_ERROR_MESSAGE =
  'Nie udało się połączyć z serwerem. Sprawdź połączenie i spróbuj ponownie.'
const SERVER_ERROR_MESSAGE = 'Wystąpił błąd serwera. Spróbuj ponownie później.'
const CLIENT_ERROR_MESSAGE = 'Wystąpił błąd podczas komunikacji z serwerem'
const INVALID_RESPONSE_MESSAGE = 'Otrzymano niepoprawną odpowiedź z serwera. Spróbuj ponownie.'

/**
 * Błąd z API (zgodny z formatem z ADR-006 i ADR-024).
 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields?: Record<string, string>,
    public readonly requestId?: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** Timeout żądania. Nie ponawiamy go: wiszący serwer dałby 3 × 15 s spinnera. */
class ApiTimeoutError extends ApiError {
  constructor(requestId?: string) {
    super(0, TIMEOUT_ERROR_MESSAGE, undefined, requestId)
  }
}

function sanitizeTelemetryPath(path: string): string {
  return path.split('?')[0] ?? path
}

/** Krótki kod błędu do pokazania użytkownikowi; w logach szukaj prefiksem, np. requestId:abc12345* */
export function shortRequestId(requestId: string): string {
  return requestId.slice(0, 8)
}

interface ApiErrorPayload {
  error?: string
  fields?: Record<string, string>
  requestId?: string
}

type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

export function setOnUnauthorized(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

function isApiErrorPayload(data: unknown): data is ApiErrorPayload {
  return typeof data === 'object' && data !== null
}

function createAbortError(signal?: AbortSignal): unknown {
  if (signal?.reason !== undefined) return signal.reason
  return new DOMException('Żądanie zostało przerwane', 'AbortError')
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError(signal))
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      window.clearTimeout(timer)
      reject(createAbortError(signal))
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  /** Limit czasu pojedynczego żądania w ms (domyślnie 15 000 ms) */
  timeoutMs?: number
}

async function executeAttempt<T>(
  path: string,
  options: RequestOptions,
  timeoutMs: number
): Promise<T> {
  const {
    body,
    headers,
    signal: callerSignal,
    timeoutMs: _ignoredTimeout,
    ...restOptions
  } = options

  if (callerSignal?.aborted) {
    throw createAbortError(callerSignal)
  }

  const isJsonBody = body !== undefined && !(body instanceof FormData)
  const controller = new AbortController()
  let timedOut = false

  const onCallerAbort = () => {
    controller.abort(callerSignal?.reason)
  }
  callerSignal?.addEventListener('abort', onCallerAbort, { once: true })

  const timer = window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    let response: Response
    try {
      response = await fetch(path, {
        credentials: 'include',
        headers: {
          ...(isJsonBody ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: isJsonBody ? JSON.stringify(body) : (body as BodyInit | null | undefined),
        ...restOptions,
        signal: controller.signal,
      })
    } catch (err) {
      if (timedOut) {
        throw new ApiTimeoutError()
      }
      if (callerSignal?.aborted) {
        throw err
      }
      throw new ApiError(0, NETWORK_ERROR_MESSAGE)
    }

    const headerRequestId = response.headers.get('x-request-id') ?? undefined

    // 204 No Content
    if (response.status === 204) {
      return undefined as T
    }

    const contentType = response.headers.get('content-type')
    const isJson = contentType ? contentType.toLowerCase().includes('application/json') : false

    let data: unknown = null
    let parseFailed = false
    try {
      data = isJson ? await response.json() : await response.text()
    } catch (err) {
      if (timedOut) {
        throw new ApiTimeoutError(headerRequestId)
      }
      if (callerSignal?.aborted) {
        throw err
      }
      parseFailed = true
    }

    if (!response.ok) {
      // 401 z /api/auth/* (złe hasło, brak sesji przy starcie) to nie wygaśnięcie sesji.
      if (response.status === 401 && !path.startsWith('/api/auth/')) {
        unauthorizedHandler?.()
      }

      let message = response.status >= 500 ? SERVER_ERROR_MESSAGE : CLIENT_ERROR_MESSAGE
      let fields: Record<string, string> | undefined
      let requestId: string | undefined

      if (isJson && !parseFailed && isApiErrorPayload(data)) {
        if (typeof data.error === 'string' && data.error.trim()) {
          message = data.error
        }
        if (typeof data.fields === 'object' && data.fields !== null) {
          fields = data.fields as Record<string, string>
        }
        if (typeof data.requestId === 'string' && data.requestId.trim()) {
          requestId = data.requestId
        }
      }

      if (!requestId && response.status >= 500 && headerRequestId) {
        requestId = headerRequestId
      }

      if (requestId && response.status >= 500) {
        message = `${message} Kod błędu: ${shortRequestId(requestId)}`
      }

      throw new ApiError(response.status, message, fields, requestId)
    }

    if (parseFailed) {
      throw new ApiError(response.status, INVALID_RESPONSE_MESSAGE, undefined, headerRequestId)
    }

    return data as T
  } finally {
    window.clearTimeout(timer)
    callerSignal?.removeEventListener('abort', onCallerAbort)
  }
}

/**
 * Wywołuje endpoint API z obsługą ciasteczek (credentials: 'include'), timeoutem (15 s)
 * i automatycznym ponawianiem wyłącznie dla bezpiecznych żądań GET przy chwilowych awariach.
 * Przy błędzie rzuca ApiError ze statusem, polami i opcjonalnym requestId (ADR-006, ADR-013, ADR-024).
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const canRetry = method === 'GET'
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const callerSignal = options.signal ?? undefined

  for (let attempt = 0; ; attempt++) {
    try {
      return await executeAttempt<T>(path, options, timeoutMs)
    } catch (err) {
      if (callerSignal?.aborted) {
        throw err
      }

      const isRetryable =
        err instanceof ApiError &&
        !(err instanceof ApiTimeoutError) &&
        (err.status === 0 || RETRYABLE_STATUSES.has(err.status))

      if (!canRetry || !isRetryable || attempt >= GET_RETRY_DELAYS_MS.length) {
        const attempts = attempt + 1
        const cleanPath = sanitizeTelemetryPath(path)

        if (err instanceof ApiTimeoutError) {
          reportEvent('api.timeout', {
            method,
            path: cleanPath,
            attempts: String(attempts),
            timeoutMs: String(timeoutMs),
            ...(err.requestId ? { requestId: err.requestId } : {}),
          })
        } else if (err instanceof ApiError && err.status === 0) {
          reportEvent('api.network_error', {
            method,
            path: cleanPath,
            attempts: String(attempts),
            online: String(typeof navigator === 'undefined' ? true : navigator.onLine),
            ...(err.requestId ? { requestId: err.requestId } : {}),
          })
        } else if (err instanceof ApiError && err.status >= 500) {
          reportError(err, {
            status: String(err.status),
            method,
            path: cleanPath,
            attempts: String(attempts),
            ...(err.requestId ? { requestId: err.requestId } : {}),
          })
        }
        throw err
      }

      const delayMs = GET_RETRY_DELAYS_MS[attempt]
      await sleepWithSignal(delayMs, callerSignal)
    }
  }
}
