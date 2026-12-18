import { afterEach, describe, expect, it, vi } from 'vitest'
import { Prisma } from '../../src/generated/prisma/client.js'
import { logger } from '../../src/logger.js'
import { extractDbErrorCodes, isTransientDbError, withDbRetry } from '../../src/utils/dbRetry.js'
import { HttpError } from '../../src/utils/httpError.js'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('extractDbErrorCodes i isTransientDbError', () => {
  it('rozpoznaje kody przejściowe Prisma i PostgreSQL (również zagnieżdżone)', () => {
    expect(isTransientDbError(Object.assign(new Error('deadlock'), { code: '40P01' }))).toBe(true)
    expect(isTransientDbError(Object.assign(new Error('serialization'), { code: '40001' }))).toBe(
      true
    )
    expect(isTransientDbError(Object.assign(new Error('tx conflict'), { code: 'P2034' }))).toBe(
      true
    )
    expect(isTransientDbError(Object.assign(new Error('pool timeout'), { code: 'P2024' }))).toBe(
      true
    )
    expect(isTransientDbError(Object.assign(new Error('unreachable'), { code: 'P1001' }))).toBe(
      true
    )
    expect(isTransientDbError(Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }))).toBe(
      true
    )
    expect(
      isTransientDbError(new Prisma.PrismaClientInitializationError('cannot connect', '7.10.1'))
    ).toBe(true)
    expect(
      isTransientDbError({
        meta: { driverAdapterError: { cause: { originalCode: '40P01' } } },
      })
    ).toBe(true)
  })

  it('nie traktuje HttpError ani błędów walidacji/unikalności jako przejściowych', () => {
    expect(isTransientDbError(new HttpError(409, 'Limit celów'))).toBe(false)
    expect(isTransientDbError(new HttpError(400, 'Złe dane'))).toBe(false)
    expect(isTransientDbError(Object.assign(new Error('unique'), { code: 'P2002' }))).toBe(false)
    expect(isTransientDbError(Object.assign(new Error('missing'), { code: 'P2025' }))).toBe(false)
    expect(isTransientDbError(new Error('plain error'))).toBe(false)
  })

  it.each(['ECONNRESET', 'EPIPE', 'ETIMEDOUT', '57P01', '08006', 'P1002'])(
    'nie ponawia zerwanego połączenia (%s), bo COMMIT mógł już przejść',
    (code) => {
      expect(isTransientDbError(Object.assign(new Error('lost'), { code }))).toBe(false)
      // Kod „bezpieczny” z wierzchu nie wygrywa z zerwanym połączeniem w przyczynie
      expect(
        isTransientDbError({ code: 'P1001', cause: Object.assign(new Error('lost'), { code }) })
      ).toBe(false)
    }
  )

  it('bezpiecznie przechodzi cykliczne referencje i AggregateError', () => {
    const inner = Object.assign(new Error('refused'), { code: 'ECONNREFUSED' })
    const agg = new AggregateError([inner], 'aggregate')
    const cyclic: Record<string, unknown> = { errorCode: 'P1001', cause: agg }
    cyclic.self = cyclic

    const codes = extractDbErrorCodes(cyclic)
    expect(codes.has('P1001')).toBe(true)
    expect(codes.has('ECONNREFUSED')).toBe(true)
  })
})

describe('withDbRetry', () => {
  it('zwraca wynik bez ponawiania, gdy pierwsza próba się powiedzie', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const sleep = vi.fn().mockResolvedValue(undefined)
    const op = vi.fn().mockResolvedValue('ok')

    const result = await withDbRetry(op, { sleep, operation: 'createGoal' })

    expect(result).toBe('ok')
    expect(op).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('ponawia transakcję przy deadlocku i zwraca wynik po odzyskaniu', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const sleep = vi.fn().mockResolvedValue(undefined)
    const deadlock = Object.assign(new Error('deadlock detected'), { code: '40P01' })
    const serialization = Object.assign(new Error('serialization failure'), { code: '40001' })
    const op = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(deadlock)
      .mockRejectedValueOnce(serialization)
      .mockResolvedValueOnce('recovered')

    const result = await withDbRetry(op, {
      sleep,
      random: () => 0.5,
      operation: 'addProgress',
    })

    expect(result).toBe('recovered')
    expect(op).toHaveBeenCalledTimes(3)
    expect(sleep).toHaveBeenNthCalledWith(1, 100)
    expect(sleep).toHaveBeenNthCalledWith(2, 250)
    expect(warn).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenNthCalledWith(
      1,
      {
        err: deadlock,
        operation: 'addProgress',
        attempt: 1,
        maxAttempts: 3,
        delayMs: 100,
      },
      'Przejściowy błąd bazy danych — ponawianie transakcji'
    )
  })

  it('rzuca błąd po wyczerpaniu limitu 2 ponowień (3 próby łącznie)', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const sleep = vi.fn().mockResolvedValue(undefined)
    const transient = Object.assign(new Error('pool timeout'), { code: 'P2024' })
    const op = vi.fn<() => Promise<never>>().mockRejectedValue(transient)

    await expect(withDbRetry(op, { sleep, random: () => 0.5 })).rejects.toBe(transient)

    expect(op).toHaveBeenCalledTimes(3)
    expect(sleep).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('nie ponawia transakcji po zerwanym połączeniu (ECONNRESET), żeby nie zdublować zapisu', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const sleep = vi.fn().mockResolvedValue(undefined)
    const reset = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })
    const op = vi.fn<() => Promise<never>>().mockRejectedValue(reset)

    await expect(withDbRetry(op, { sleep })).rejects.toBe(reset)

    expect(op).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('nigdy nie ponawia HttpError (4xx) ani zwykłych błędów', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const sleep = vi.fn().mockResolvedValue(undefined)
    const businessError = new HttpError(409, 'Ten dzień jest już zapisany')
    const op = vi.fn<() => Promise<never>>().mockRejectedValue(businessError)

    await expect(withDbRetry(op, { sleep })).rejects.toBe(businessError)

    expect(op).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })
})
