import http from 'node:http'
import type { AddressInfo } from 'node:net'
import pino from 'pino'
import { createApp } from '../src/app.js'

export interface FuzzRequest {
  method: string
  path: string
  headers: Record<string, string>
  body?: string
}

export interface FuzzResponse {
  status: number
  contentType: string
  text: string
  /** Komunikat błędu z logów serwera dla tego żądania (nie trafia do klienta) */
  logged: string | null
}

const REQUEST_TIMEOUT_MS = 10_000

/** Prisma dokleja do komunikatu fragment kodu; przyczyna jest w ostatniej linii */
function lastLine(message: string): string {
  return message.trim().split('\n').at(-1)?.trim() ?? ''
}

/**
 * Aplikacja na losowym porcie lokalnym. Prawdziwy serwer HTTP, a nie Supertest, bo chcemy wysyłać
 * także adresy i body, których klient wysokiego poziomu by nie przepuścił.
 */
export async function startTarget() {
  const loggedErrors = new Map<string, string>()
  const logger = pino(
    { level: 'warn' },
    {
      write(line: string) {
        const entry = JSON.parse(line) as { requestId?: string; err?: { message?: string } }
        if (entry.requestId && entry.err?.message && !loggedErrors.has(entry.requestId)) {
          loggedErrors.set(entry.requestId, lastLine(entry.err.message))
        }
      },
    }
  )
  const server = http.createServer(createApp(logger))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const agent = new http.Agent({ keepAlive: true })
  let counter = 0

  function send(request: FuzzRequest): Promise<FuzzResponse> {
    const requestId = `fuzz-${++counter}`
    return new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: '127.0.0.1',
          port,
          agent,
          method: request.method,
          path: request.path,
          headers: {
            ...request.headers,
            'x-request-id': requestId,
            'content-length': String(Buffer.byteLength(request.body ?? '')),
          },
          timeout: REQUEST_TIMEOUT_MS,
        },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (chunk: Buffer) => chunks.push(chunk))
          res.on('error', reject)
          res.on('end', () => {
            const logged = loggedErrors.get(requestId) ?? null
            loggedErrors.delete(requestId)
            resolve({
              status: res.statusCode ?? 0,
              contentType: res.headers['content-type'] ?? '',
              text: Buffer.concat(chunks).toString('utf8'),
              logged,
            })
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('Brak odpowiedzi serwera w 10 s')))
      req.on('error', reject)
      req.end(request.body)
    })
  }

  async function close() {
    agent.destroy()
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }

  return { send, close, port }
}

export type Target = Awaited<ReturnType<typeof startTarget>>
