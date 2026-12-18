import {
  TransportItemType,
  getWebInstrumentations,
  initializeFaro,
  type ExceptionEvent,
  type Faro,
  type TransportItem,
} from '@grafana/faro-web-sdk'

const PER_KEY_MS = 60_000 // ten sam błąd max raz na minutę
const MAX_EXCEPTIONS = 20 // max wyjątków na załadowanie strony
const lastSent = new Map<string, number>()
let exceptions = 0
let faroInstance: Faro | null = null

export function throttleFaroItem(
  item: TransportItem,
  now: number = Date.now()
): TransportItem | null {
  if (item.type !== TransportItemType.EXCEPTION) return item
  const payload = item.payload as Partial<ExceptionEvent>
  const key = `${payload.type ?? 'Error'}:${payload.value ?? ''}`
  if (now - (lastSent.get(key) ?? 0) < PER_KEY_MS) return null
  if (exceptions >= MAX_EXCEPTIONS) return null
  exceptions += 1
  lastSent.set(key, now)
  return item
}

export function initFaro() {
  if (!import.meta.env.PROD) return
  faroInstance = initializeFaro({
    url: `${location.origin}/collect`,
    app: {
      name: 'secretgoals',
      version: import.meta.env.VITE_APP_VERSION,
      // Ten sam obraz (ten sam SHA) trafia na main i prod, więc środowisko bierzemy z hostname
      environment: location.hostname === 'io.pamelo.pl' ? 'prod' : 'main',
    },
    instrumentations: getWebInstrumentations({ captureConsole: false }),
    dedupe: true,
    beforeSend: (item) => throttleFaroItem(item),
  })
}

/**
 * Wysyła błąd złapany np. przez React Error Boundary albo 5xx z API (nie jest „uncaught”).
 * context trafia do Faro jako pola wyjątku (np. requestId do korelacji z logami backendu).
 */
export function reportError(error: Error, context?: Record<string, string>) {
  faroInstance?.api.pushError(error, context ? { context } : undefined)
}
