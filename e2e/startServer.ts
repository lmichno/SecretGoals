/**
 * Uruchamia backend Express dla testów E2E Playwrighta na odizolowanej bazie server/prisma/e2e.db.
 * Przed startem usuwa poprzednią bazę e2e.db i nakłada migracje Prisma, dzięki czemu
 * dev.db, test.db i perf.db pozostają nietknięte, a Windows nie blokuje pliku bazy.
 */
import { execSync, spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SERVER_DIR = fileURLToPath(new URL('../server', import.meta.url))
const E2E_DB_PATH = fileURLToPath(new URL('../server/prisma/e2e.db', import.meta.url))

const env: NodeJS.ProcessEnv = {
  ...process.env,
  PORT: process.env.PORT ?? '5055',
  DATABASE_URL: process.env.DATABASE_URL ?? 'file:./prisma/e2e.db',
  JWT_SECRET: process.env.JWT_SECRET ?? 'e2e-test-secret-do-not-use-in-prod',
  NODE_ENV: process.env.NODE_ENV ?? 'test',
}

for (const suffix of ['', '-journal', '-wal', '-shm']) {
  rmSync(`${E2E_DB_PATH}${suffix}`, { force: true })
}

execSync('npx prisma migrate deploy', {
  cwd: SERVER_DIR,
  stdio: 'inherit',
  env,
})

const child = spawn('npx tsx src/index.ts', {
  cwd: SERVER_DIR,
  stdio: 'inherit',
  shell: true,
  env,
})

const forwardSignal = (signal: NodeJS.Signals) => {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill(signal)
  }
}

process.on('SIGINT', () => forwardSignal('SIGINT'))
process.on('SIGTERM', () => forwardSignal('SIGTERM'))

child.on('exit', (code) => {
  process.exit(code ?? 0)
})
