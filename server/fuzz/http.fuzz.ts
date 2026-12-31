import * as fc from 'fast-check'
import net from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import prisma from '../src/prisma.js'
import { FUZZ_RUNS, FUZZ_SEED } from './settings.js'
import { startTarget, type Target } from './target.js'

let target: Target

beforeAll(async () => {
  target = await startTarget()
})
afterAll(async () => {
  await target.close()
  await prisma.$disconnect()
})

/** Wysyła surowe bajty, zamyka zapis i zwraca wszystko, co odpowiedział serwer */
function sendRaw(bytes: Uint8Array): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(target.port, '127.0.0.1')
    const chunks: Buffer[] = []
    socket.setTimeout(5_000, () => socket.destroy(new Error('Serwer nie zamknął połączenia')))
    socket.on('data', (chunk: Buffer) => chunks.push(chunk))
    socket.on('error', (error: NodeJS.ErrnoException) => {
      // Zerwanie połączenia to dozwolona reakcja na śmieci
      if (error.code === 'ECONNRESET' || error.code === 'EPIPE') resolve('')
      else reject(error)
    })
    socket.on('close', () => resolve(Buffer.concat(chunks).toString('latin1')))
    socket.end(bytes)
  })
}

const VALID =
  'POST /api/auth/login HTTP/1.1\r\nHost: x\r\nConnection: close\r\n' +
  'Content-Type: application/json\r\nContent-Length: 2\r\n\r\n{}'

/** Poprawne żądanie z podmienionymi, wyciętymi albo wstawionymi bajtami */
const mutatedRequest = fc
  .array(
    fc.record({
      at: fc.nat(VALID.length - 1),
      remove: fc.nat(12),
      insert: fc.oneof(
        fc.uint8Array({ maxLength: 6 }).map((bytes) => Buffer.from(bytes).toString('latin1')),
        fc.constantFrom(
          '\r\n',
          '\0',
          ' ',
          'Transfer-Encoding: chunked\r\n',
          'Content-Length: 99\r\n'
        )
      ),
    }),
    { minLength: 1, maxLength: 4 }
  )
  .map((edits) => {
    let text = VALID
    for (const { at, remove, insert } of edits) {
      text = text.slice(0, at) + insert + text.slice(at + remove)
    }
    return Buffer.from(text, 'latin1')
  })

describe(`fuzzing protokołu HTTP (FUZZ_SEED=${FUZZ_SEED})`, () => {
  it('uszkodzone żądanie nie daje 5xx i nie wywraca serwera', async () => {
    await fc.assert(
      fc.asyncProperty(mutatedRequest, async (bytes) => {
        expect(await sendRaw(bytes)).not.toMatch(/^HTTP\/1\.1 5\d\d/)
      }),
      { seed: FUZZ_SEED, numRuns: FUZZ_RUNS }
    )

    const health = await target.send({ method: 'GET', path: '/api/health', headers: {} })
    expect(health.status).toBe(200)
  })
})
