import { mkdirSync, writeFileSync } from 'node:fs'
import { FUZZ_RUNS, FUZZ_SEED } from './settings.js'

const RESULTS_DIR = new URL('./results/', import.meta.url)

interface Finding {
  endpoint: string
  violation: string
  count: number
  /** Najkrótsze żądanie, które wywołało problem */
  example: string
}

interface EndpointStats {
  requests: number
  /** Liczba odpowiedzi według kodu HTTP */
  statuses: Record<string, number>
  violations: number
}

const EXAMPLE_MAX_LENGTH = 400

/** Zbiera liczniki i znalezione problemy ze wszystkich endpointów do jednego raportu */
export class FuzzReport {
  private readonly endpoints = new Map<string, EndpointStats>()
  private readonly findings = new Map<string, Finding>()

  record(endpoint: string, status: number | null, violation: string | null, example: string) {
    const stats = this.endpoints.get(endpoint) ?? { requests: 0, statuses: {}, violations: 0 }
    this.endpoints.set(endpoint, stats)
    const label = status === null ? 'brak' : String(status)
    stats.requests++
    stats.statuses[label] = (stats.statuses[label] ?? 0) + 1
    if (!violation) return

    stats.violations++
    const key = `${endpoint}\n${violation}`
    const finding = this.findings.get(key)
    if (!finding) this.findings.set(key, { endpoint, violation, count: 1, example })
    else {
      finding.count++
      if (example.length < finding.example.length) finding.example = example
    }
  }

  successes(endpoint: string): number {
    const statuses = this.endpoints.get(endpoint)?.statuses ?? {}
    return Object.entries(statuses).reduce((n, [s, c]) => (s.startsWith('2') ? n + c : n), 0)
  }

  findingsFor(endpoint: string): Finding[] {
    return [...this.findings.values()].filter((f) => f.endpoint === endpoint)
  }

  /** Zapisuje fuzz/results/api.json i wypisuje podsumowanie */
  save() {
    const stats = [...this.endpoints.values()]
    const statuses: Record<string, number> = {}
    for (const s of stats) {
      for (const [code, n] of Object.entries(s.statuses)) statuses[code] = (statuses[code] ?? 0) + n
    }
    const summary = {
      seed: FUZZ_SEED,
      runs: FUZZ_RUNS,
      endpoints: this.endpoints.size,
      requests: stats.reduce((n, s) => n + s.requests, 0),
      violations: stats.reduce((n, s) => n + s.violations, 0),
      statuses,
    }
    const findings = [...this.findings.values()]
      .toSorted((a, b) => b.count - a.count)
      .map((f) => ({ ...f, example: f.example.slice(0, EXAMPLE_MAX_LENGTH) }))

    mkdirSync(RESULTS_DIR, { recursive: true })
    writeFileSync(
      new URL('api.json', RESULTS_DIR),
      `${JSON.stringify({ ...summary, findings, byEndpoint: Object.fromEntries(this.endpoints) }, null, 2)}\n`
    )
    console.info(`Fuzzing API: ${JSON.stringify(summary)}`)
  }
}
