import {
  TransportItemType,
  getWebInstrumentations,
  initializeFaro,
  type EventEvent,
  type ExceptionEvent,
  type Faro,
  type TransportItem,
} from '@grafana/faro-web-sdk'

const PER_KEY_MS = 60_000 // ten sam błąd max raz na minutę
const MAX_EXCEPTIONS = 20 // max wyjątków na załadowanie strony
const MAX_EVENTS = 50 // max zdarzeń sieciowych na załadowanie strony
const OWN_EVENT_PREFIXES = ['api.', 'network.']
const lastSent = new Map<string, number>()
let exceptions = 0
let events = 0
let faroInstance: Faro | null = null
let networkListenersRegistered = false

export function throttleFaroItem(
  item: TransportItem,
  now: number = Date.now()
): TransportItem | null {
  if (item.type === TransportItemType.EVENT) {
    // Limit dotyczy tylko naszych zdarzeń (reportEvent). Faro wysyła też własne
    // (faro.performance.*, faro.navigation, session_*), które nie mogą zjadać puli api.*/network.*.
    const name = (item.payload as Partial<EventEvent>).name ?? ''
    if (!OWN_EVENT_PREFIXES.some((prefix) => name.startsWith(prefix))) return item
    if (events >= MAX_EVENTS) return null
    events += 1
    return item
  }
  if (item.type !== TransportItemType.EXCEPTION) return item
  const payload = item.payload as Partial<ExceptionEvent>
  const key = `${payload.type ?? 'Error'}:${payload.value ?? ''}`
  if (now - (lastSent.get(key) ?? 0) < PER_KEY_MS) return null
  if (exceptions >= MAX_EXCEPTIONS) return null
  exceptions += 1
  lastSent.set(key, now)
  return item
}

function registerNetworkListeners() {
  if (networkListenersRegistered || typeof window === 'undefined') return
  networkListenersRegistered = true
  window.addEventListener('offline', () => {
    reportEvent('network.offline')
  })
  window.addEventListener('online', () => {
    reportEvent('network.online')
  })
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
  registerNetworkListeners()
}

/**
 * Wysyła błąd złapany np. przez React Error Boundary albo 5xx z API (nie jest „uncaught”).
 * context trafia do Faro jako pola wyjątku (np. requestId do korelacji z logami backendu).
 */
export function reportError(error: Error, context?: Record<string, string>) {
  faroInstance?.api.pushError(error, context ? { context } : undefined)
}

/**
 * Wysyła zdarzenie techniczne z frontendu (np. api.network_error, api.timeout, network.offline/online).
 * Zdarzenia biznesowe loguje wyłącznie backend.
 */
export function reportEvent(name: string, attributes?: Record<string, string>) {
  faroInstance?.api.pushEvent(name, attributes, undefined, { skipDedupe: true })
}
