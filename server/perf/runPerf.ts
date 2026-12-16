/**
 * Orkiestrator testów wydajnościowych SecretGoals (k6).
 *
 * Użycie (z katalogu server/):
 *   npm run perf                       – pełny zestaw 7 scenariuszy (ok. 9-10 min)
 *   npm run perf:smoke                 – szybka weryfikacja wszystkich 7 scenariuszy (~1.5 min)
 *   tsx perf/runPerf.ts --only health,goals-read [--smoke] [--no-seed] [--no-build]
 */
import { execSync, spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url))
const PERF_DIR = fileURLToPath(new URL('.', import.meta.url))
const SCENARIOS_DIR = join(PERF_DIR, 'scenarios')
const RESULTS_DIR = join(PERF_DIR, 'results')
const MANIFEST_PATH = join(PERF_DIR, '.perf-manifest.json')

const PERF_PORT = Number(process.env.PERF_PORT) || 5050
const BASE_URL = `http://127.0.0.1:${PERF_PORT}`
const PERF_DB_URL =
  process.env.PERF_DATABASE_URL ??
  'postgresql://secretgoals:secretgoals@localhost:5432/secretgoals_perf'

const ALL_SCENARIOS = [
  'health',
  'goals-read',
  'goals-write',
  'auth-login',
  'progress-flow',
  'data-volume',
  'stress-ramp',
] as const

type ScenarioName = (typeof ALL_SCENARIOS)[number]

/**
 * Scenariusze z udokumentowanym, świadomym przekroczeniem progu (ADR-008: bcrypt cost 10),
 * wyłączone z bramki kodu wyjścia procesu.
 */
const KNOWN_FAILING_SCENARIOS = new Set<ScenarioName>(['auth-login'])

interface K6MetricSummary {
  min?: number
  avg?: number
  med?: number
  max?: number
  'p(90)'?: number
  'p(95)'?: number
  'p(99)'?: number
  count?: number
  rate?: number
  passes?: number
  fails?: number
  value?: number
  thresholds?: Record<string, boolean>
}

interface K6SummaryJson {
  metrics?: Record<string, K6MetricSummary>
}

interface ScenarioRunResult {
  name: ScenarioName
  exitCode: number
  passed: boolean
  knownFailure: boolean
  durationSec: number
  requests: number
  rps: number
  errorRate: number
  p50Ms: number | null
  p95Ms: number | null
  p99Ms: number | null
  avgMs: number | null
  thresholds: Record<string, boolean>
  summaryFile: string
}

function parseCliArgs(argv: string[]) {
  const smoke = argv.includes('--smoke')
  const skipBuild = argv.includes('--no-build')
  const skipSeed = argv.includes('--no-seed')
  const onlyIdx = argv.indexOf('--only')
  let scenarios: ScenarioName[] = [...ALL_SCENARIOS]

  if (onlyIdx !== -1 && argv[onlyIdx + 1]) {
    const requested = argv[onlyIdx + 1]!.split(',').map((s) => s.trim())
    const invalid = requested.filter((s) => !(ALL_SCENARIOS as readonly string[]).includes(s))
    if (invalid.length > 0) {
      throw new Error(
        `Nieznane scenariusze: ${invalid.join(', ')}. Dozwolone: ${ALL_SCENARIOS.join(', ')}`
      )
    }
    scenarios = requested as ScenarioName[]
  }

  return { smoke, skipBuild, skipSeed, scenarios }
}

function resolveK6Binary(): string {
  if (process.env.K6_BIN && existsSync(process.env.K6_BIN)) return process.env.K6_BIN

  const inPath = spawnSync('k6', ['version'], { stdio: 'pipe' })
  if (inPath.status === 0) return 'k6'

  const winCandidates = [
    'C:\\Program Files\\k6\\k6.exe',
    join(process.env.LOCALAPPDATA ?? '', 'Microsoft\\WinGet\\Links\\k6.exe'),
  ]
  for (const candidate of winCandidates) {
    if (candidate && existsSync(candidate)) return candidate
  }

  throw new Error(
    'Nie znaleziono k6. Zainstaluj k6 (Windows: `winget install k6 --source winget`, macOS: `brew install k6`, Linux: https://grafana.com/docs/k6/latest/set-up/install-k6/) lub ustaw K6_BIN.'
  )
}

async function stopServerProcess(child: ChildProcess, graceMs = 3_000): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return

  const exited = new Promise<void>((resolve) => {
    child.once('exit', () => resolve())
  })

  child.kill('SIGTERM')

  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), graceMs)
  })

  const outcome = await Promise.race([exited.then(() => 'exited' as const), timedOut])
  if (timer) clearTimeout(timer)

  if (outcome === 'timeout' && child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL')
    await exited
  }
}

async function waitForServerHealth(url: string, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/api/health`)
      if (res.ok) return
    } catch {
      // Serwer jeszcze wstaje
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`Serwer nie odpowiedział na ${url}/api/health w ciągu ${timeoutMs} ms`)
}

function extractThresholds(summary: K6SummaryJson): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const [metricName, metric] of Object.entries(summary.metrics ?? {})) {
    if (!metric.thresholds) continue
    // W --summary-export k6 zapisuje true, gdy próg został PRZEKROCZONY (failed), a false gdy przeszedł
    for (const [expr, failed] of Object.entries(metric.thresholds)) {
      out[`${metricName} (${expr})`] = !failed
    }
  }
  return out
}

function runScenario(k6Bin: string, name: ScenarioName, smoke: boolean): ScenarioRunResult {
  const scriptPath = join(SCENARIOS_DIR, `${name}.ts`)
  const summaryFile = join(RESULTS_DIR, `${name}.json`)

  console.info(
    `\n==================== [${name}] (${smoke ? 'SMOKE' : 'FULL'}) ====================`
  )
  const startedAt = Date.now()
  const proc = spawnSync(
    k6Bin,
    [
      'run',
      '--summary-trend-stats=min,avg,med,p(90),p(95),p(99),max',
      `--summary-export=${summaryFile}`,
      scriptPath,
    ],
    {
      cwd: SERVER_DIR,
      stdio: 'inherit',
      env: {
        ...process.env,
        BASE_URL,
        PERF_MODE: smoke ? 'smoke' : 'full',
      },
    }
  )
  const durationSec = (Date.now() - startedAt) / 1000
  const exitCode = proc.status ?? 1

  let summary: K6SummaryJson = {}
  if (existsSync(summaryFile)) {
    summary = JSON.parse(readFileSync(summaryFile, 'utf8')) as K6SummaryJson
  }

  const reqs = summary.metrics?.http_reqs
  const dur =
    summary.metrics?.['http_req_duration{phase:measure}'] ?? summary.metrics?.http_req_duration
  const failed = summary.metrics?.http_req_failed
  const thresholds = extractThresholds(summary)

  // k6 zwraca 0 gdy wszystko ok, 99 gdy przekroczony został próg (threshold)
  const passed = exitCode === 0
  const knownFailure = !passed && KNOWN_FAILING_SCENARIOS.has(name)

  return {
    name,
    exitCode,
    passed,
    knownFailure,
    durationSec: Number(durationSec.toFixed(1)),
    requests: reqs?.count ?? 0,
    rps: Number((reqs?.rate ?? 0).toFixed(1)),
    errorRate: Number(((failed?.value ?? 0) * 100).toFixed(3)),
    p50Ms: dur?.med !== undefined ? Number(dur.med.toFixed(2)) : null,
    p95Ms: dur?.['p(95)'] !== undefined ? Number(dur['p(95)'].toFixed(2)) : null,
    p99Ms: dur?.['p(99)'] !== undefined ? Number(dur['p(99)'].toFixed(2)) : null,
    avgMs: dur?.avg !== undefined ? Number(dur.avg.toFixed(2)) : null,
    thresholds,
    summaryFile: `server/perf/results/${name}.json`,
  }
}

async function main() {
  const { smoke, skipBuild, skipSeed, scenarios } = parseCliArgs(process.argv.slice(2))
  const k6Bin = resolveK6Binary()
  const k6Version = spawnSync(k6Bin, ['version'], { encoding: 'utf8' }).stdout.trim()
  console.info(`[perf] Używam: ${k6Version} (${k6Bin})`)

  mkdirSync(RESULTS_DIR, { recursive: true })

  if (!skipBuild) {
    console.info('[perf] Buduję serwer (npm run build)...')
    execSync('npm run build', { cwd: SERVER_DIR, stdio: 'inherit' })
  }

  if (!skipSeed || !existsSync(MANIFEST_PATH)) {
    console.info('[perf] Przygotowuję bazę wydajnościową PostgreSQL...')
    execSync('npx tsx perf/seedPerf.ts', {
      cwd: SERVER_DIR,
      stdio: 'inherit',
      env: { ...process.env, PERF_DATABASE_URL: PERF_DB_URL },
    })
  }

  console.info(`[perf] Uruchamiam serwer produkcyjny na ${BASE_URL} (baza wydajnościowa)...`)
  const serverProc = spawn(process.execPath, ['dist/index.js'], {
    cwd: SERVER_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PERF_PORT),
      DATABASE_URL: PERF_DB_URL,
      JWT_SECRET: 'sekret-tylko-do-testow-wydajnosciowych',
    },
  })

  serverProc.stdout?.on('data', (chunk: Buffer) => {
    const line = chunk.toString().trim()
    if (line) console.info(`[server] ${line}`)
  })
  serverProc.stderr?.on('data', (chunk: Buffer) => {
    const line = chunk.toString().trim()
    if (line) console.error(`[server:stderr] ${line}`)
  })

  try {
    await waitForServerHealth(BASE_URL)
    console.info('[perf] Serwer gotowy. Rozpoczynam scenariusze k6...')

    const results: ScenarioRunResult[] = []
    for (const scenario of scenarios) {
      results.push(runScenario(k6Bin, scenario, smoke))
    }

    const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as Record<string, unknown>
    const aggregate = {
      generatedAt: new Date().toISOString(),
      mode: smoke ? 'smoke' : 'full',
      k6Version,
      nodeVersion: process.version,
      baseUrl: BASE_URL,
      dbStats: manifest.dbStats,
      results,
    }
    const aggregatePath = join(RESULTS_DIR, 'summary.json')
    writeFileSync(aggregatePath, JSON.stringify(aggregate, null, 2), 'utf8')

    console.info('\n==================== PODSUMOWANIE ====================')
    for (const r of results) {
      const status = r.passed
        ? 'PASS'
        : r.knownFailure
          ? `KNOWN FAIL (${r.exitCode})`
          : `FAIL (exit ${r.exitCode})`
      console.info(
        `${r.name.padEnd(15)} | ${status.padEnd(16)} | req=${String(r.requests).padStart(6)} | ` +
          `rps=${String(r.rps).padStart(7)} | p50=${String(r.p50Ms ?? '-').padStart(7)} ms | ` +
          `p95=${String(r.p95Ms ?? '-').padStart(7)} ms | p99=${String(r.p99Ms ?? '-').padStart(7)} ms | ` +
          `err=${r.errorRate}%`
      )
    }
    console.info(`\nPełne wyniki zapisano w: ${aggregatePath}`)

    const unexpectedFailures = results.filter((r) => !r.passed && !r.knownFailure)
    if (unexpectedFailures.length > 0) {
      console.error(
        `[perf] Niepowodzenie bramki wydajnościowej dla scenariuszy: ${unexpectedFailures.map((r) => r.name).join(', ')}.`
      )
      process.exitCode = 1
    }
  } finally {
    await stopServerProcess(serverProc)
  }
}

main().catch((err) => {
  console.error('[perf] Błąd uruchomienia testów wydajnościowych:', err)
  process.exitCode = 1
})
