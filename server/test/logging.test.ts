import { Writable } from 'node:stream'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { createLogger } from '../src/logger.js'
import { prisma, resetDatabase } from './helpers.js'

interface LogRecord {
  level: number
  service?: string
  env?: string
  version?: string
  requestId?: string
  userId?: string
  event?: string
  reason?: string
  goalId?: string
  entryId?: string
  postId?: string
  commentId?: string
  msg?: string
  req?: Record<string, unknown>
  res?: Record<string, unknown>
}

function createLoggingHarness() {
  const rawLines: string[] = []
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      rawLines.push(chunk.toString('utf8'))
      callback()
    },
  })

  const testLogger = createLogger(stream, {
    NODE_ENV: 'production',
    APP_ENV: 'main',
    APP_VERSION: 'sha-test-123',
    LOG_LEVEL: 'info',
  })
  const testApp = createApp(testLogger)

  function parsedLogs(): LogRecord[] {
    return rawLines.map((line) => JSON.parse(line) as LogRecord)
  }

  function findEvent(event: string): LogRecord | undefined {
    return parsedLogs().find((entry) => entry.event === event)
  }

  function allRaw(): string {
    return rawLines.join('\n')
  }

  return { testApp, rawLines, parsedLogs, findEvent, allRaw }
}

beforeEach(async () => {
  vi.restoreAllMocks()
  await resetDatabase()
})

afterAll(() => prisma.$disconnect())

describe('Zdarzenia biznesowe i ochrona danych w logach (docs/logging.md)', () => {
  it('loguje zdarzenia auth (register, login succeeded/failed, logout) bez e-maila, hasła, ciasteczek i IP', async () => {
    const { testApp, findEvent, parsedLogs, allRaw } = createLoggingHarness()
    const agent = request.agent(testApp)
    const email = 'tajny.user@secretgoals.pl'
    const password = 'SuperTajneHaslo99!'
    const clientIp = '203.0.113.55'

    const registerRes = await agent
      .post('/api/auth/register')
      .set('X-Request-Id', 'req-auth-reg')
      .set('X-Forwarded-For', clientIp)
      .send({ email, password })
    expect(registerRes.status).toBe(201)
    const userId = registerRes.body.id as string

    const regLog = findEvent('auth.register')
    expect(regLog).toMatchObject({
      level: 30,
      service: 'secretgoals-backend',
      env: 'main',
      version: 'sha-test-123',
      requestId: 'req-auth-reg',
      userId,
      event: 'auth.register',
      msg: 'user registered',
    })

    const badPassRes = await request(testApp)
      .post('/api/auth/login')
      .set('X-Request-Id', 'req-auth-fail-pass')
      .set('X-Forwarded-For', clientIp)
      .send({ email, password: 'ZleHaslo99!' })
    expect(badPassRes.status).toBe(401)

    const badUserRes = await request(testApp)
      .post('/api/auth/login')
      .set('X-Request-Id', 'req-auth-fail-user')
      .set('X-Forwarded-For', clientIp)
      .send({ email: 'nieistnieje@secretgoals.pl', password })
    expect(badUserRes.status).toBe(401)

    const failedEvents = parsedLogs().filter((entry) => entry.event === 'auth.login.failed')
    expect(failedEvents).toHaveLength(2)
    expect(failedEvents[0]).toMatchObject({
      level: 40,
      requestId: 'req-auth-fail-pass',
      event: 'auth.login.failed',
      reason: 'invalid_password',
    })
    expect(failedEvents[0]?.userId).toBeUndefined()
    expect(failedEvents[1]).toMatchObject({
      level: 40,
      requestId: 'req-auth-fail-user',
      event: 'auth.login.failed',
      reason: 'user_not_found',
    })

    const loginRes = await agent
      .post('/api/auth/login')
      .set('X-Request-Id', 'req-auth-ok')
      .set('X-Forwarded-For', clientIp)
      .send({ email, password })
    expect(loginRes.status).toBe(200)

    expect(findEvent('auth.login.succeeded')).toMatchObject({
      level: 30,
      requestId: 'req-auth-ok',
      userId,
      event: 'auth.login.succeeded',
    })

    const logoutRes = await agent
      .post('/api/auth/logout')
      .set('X-Request-Id', 'req-auth-logout')
      .set('X-Forwarded-For', clientIp)
    expect(logoutRes.status).toBe(204)

    expect(findEvent('auth.logout')).toMatchObject({
      level: 30,
      requestId: 'req-auth-logout',
      userId,
      event: 'auth.logout',
    })

    const raw = allRaw()
    expect(raw).not.toContain(email)
    expect(raw).not.toContain('nieistnieje@secretgoals.pl')
    expect(raw).not.toContain(password)
    expect(raw).not.toContain('ZleHaslo99!')
    expect(raw).not.toContain('sg_token')
    expect(raw).not.toContain(clientIp)
    expect(raw).not.toContain('remoteAddress')
  })

  it('loguje zdarzenia goal (created, updated, deleted) z automatycznym userId i bez treści celu', async () => {
    const { testApp, findEvent, allRaw } = createLoggingHarness()
    const agent = request.agent(testApp)
    const reg = await agent
      .post('/api/auth/register')
      .send({ email: 'celownik@secretgoals.pl', password: 'HasloCel123' })
    const userId = reg.body.id as string

    const secretTitle = 'Bardzo Prywatny Cel Finansowy'
    const secretDescription = 'Poufny opis celu do ukrycia przed logami'

    const createRes = await agent.post('/api/goals').set('X-Request-Id', 'req-goal-create').send({
      title: secretTitle,
      description: secretDescription,
      category: 'finanse',
      type: 'amount',
      targetValue: 1000,
      isPublic: false,
    })
    expect(createRes.status).toBe(201)
    const goalId = createRes.body.id as string

    expect(findEvent('goal.created')).toMatchObject({
      level: 30,
      service: 'secretgoals-backend',
      env: 'main',
      version: 'sha-test-123',
      requestId: 'req-goal-create',
      userId,
      goalId,
      event: 'goal.created',
      msg: 'goal created',
    })

    const updateRes = await agent
      .patch(`/api/goals/${goalId}`)
      .set('X-Request-Id', 'req-goal-update')
      .send({ status: 'completed' })
    expect(updateRes.status).toBe(200)

    expect(findEvent('goal.updated')).toMatchObject({
      level: 30,
      requestId: 'req-goal-update',
      userId,
      goalId,
      event: 'goal.updated',
    })

    const deleteRes = await agent
      .delete(`/api/goals/${goalId}`)
      .set('X-Request-Id', 'req-goal-delete')
    expect(deleteRes.status).toBe(204)

    expect(findEvent('goal.deleted')).toMatchObject({
      level: 30,
      requestId: 'req-goal-delete',
      userId,
      goalId,
      event: 'goal.deleted',
    })

    const raw = allRaw()
    expect(raw).not.toContain(secretTitle)
    expect(raw).not.toContain(secretDescription)
    expect(raw).not.toContain('celownik@secretgoals.pl')
    expect(raw).not.toContain('HasloCel123')
  })

  it('loguje zdarzenia postępu i społeczności (progress, post, support, comment) bez treści wpisów', async () => {
    const { testApp, findEvent, allRaw } = createLoggingHarness()

    const author = request.agent(testApp)
    const authorReg = await author
      .post('/api/auth/register')
      .send({ email: 'autor@secretgoals.pl', password: 'HasloAutora1' })
    const authorId = authorReg.body.id as string

    const supporter = request.agent(testApp)
    const supporterReg = await supporter
      .post('/api/auth/register')
      .send({ email: 'kibic@secretgoals.pl', password: 'HasloKibica1' })
    const supporterId = supporterReg.body.id as string

    const goalRes = await author.post('/api/goals').send({
      title: 'Oszczędzam na kurs',
      category: 'finanse',
      type: 'amount',
      targetValue: 100,
      isPublic: true,
    })
    expect(goalRes.status).toBe(201)
    const goalId = goalRes.body.id as string

    const secretNote = 'Prywatna notatka z wpłaty 30 zł'
    const progressRes = await author
      .post(`/api/goals/${goalId}/progress`)
      .set('X-Request-Id', 'req-prog-add')
      .send({ amount: 30, note: secretNote, shareNote: false })
    expect(progressRes.status).toBe(201)
    const entryId = progressRes.body.entry.id as string
    const milestonePostId = progressRes.body.events[0]?.postId as string
    expect(milestonePostId).toBeTruthy()

    expect(findEvent('progress.created')).toMatchObject({
      level: 30,
      requestId: 'req-prog-add',
      userId: authorId,
      goalId,
      entryId,
      event: 'progress.created',
    })

    const secretPostText = 'Pochwalę się sekretnym opisem progu'
    const postUpdateRes = await author
      .patch(`/api/posts/${milestonePostId}`)
      .set('X-Request-Id', 'req-post-upd')
      .send({ content: secretPostText })
    expect(postUpdateRes.status).toBe(200)

    expect(findEvent('post.updated')).toMatchObject({
      level: 30,
      requestId: 'req-post-upd',
      userId: authorId,
      postId: milestonePostId,
      event: 'post.updated',
    })

    const supportAddRes = await supporter
      .post(`/api/posts/${milestonePostId}/support`)
      .set('X-Request-Id', 'req-sup-add')
    expect(supportAddRes.status).toBe(200)
    expect(findEvent('support.added')).toMatchObject({
      level: 30,
      requestId: 'req-sup-add',
      userId: supporterId,
      postId: milestonePostId,
      event: 'support.added',
    })

    const supportRemoveRes = await supporter
      .delete(`/api/posts/${milestonePostId}/support`)
      .set('X-Request-Id', 'req-sup-rem')
    expect(supportRemoveRes.status).toBe(200)
    expect(findEvent('support.removed')).toMatchObject({
      level: 30,
      requestId: 'req-sup-rem',
      userId: supporterId,
      postId: milestonePostId,
      event: 'support.removed',
    })

    const secretComment = 'Tajny komentarz wspierający pod postem'
    const commentRes = await supporter
      .post(`/api/posts/${milestonePostId}/comments`)
      .set('X-Request-Id', 'req-com-add')
      .send({ content: secretComment })
    expect(commentRes.status).toBe(201)
    const commentId = commentRes.body.id as string

    expect(findEvent('comment.created')).toMatchObject({
      level: 30,
      requestId: 'req-com-add',
      userId: supporterId,
      postId: milestonePostId,
      commentId,
      event: 'comment.created',
    })

    const commentDelRes = await supporter
      .delete(`/api/posts/${milestonePostId}/comments/${commentId}`)
      .set('X-Request-Id', 'req-com-del')
    expect(commentDelRes.status).toBe(204)

    expect(findEvent('comment.deleted')).toMatchObject({
      level: 30,
      requestId: 'req-com-del',
      userId: supporterId,
      postId: milestonePostId,
      commentId,
      event: 'comment.deleted',
    })

    const progressDelRes = await author
      .delete(`/api/goals/${goalId}/progress/${entryId}`)
      .set('X-Request-Id', 'req-prog-del')
    expect(progressDelRes.status).toBe(200)

    expect(findEvent('progress.deleted')).toMatchObject({
      level: 30,
      requestId: 'req-prog-del',
      userId: authorId,
      goalId,
      entryId,
      event: 'progress.deleted',
    })

    const raw = allRaw()
    expect(raw).not.toContain(secretNote)
    expect(raw).not.toContain(secretPostText)
    expect(raw).not.toContain(secretComment)
    expect(raw).not.toContain('Oszczędzam na kurs')
  })

  it('loguje żądania HTTP z poziomami 4xx=warn i 5xx=error, pomija /metrics i /api/health oraz nie loguje IP', async () => {
    const { testApp, parsedLogs, allRaw } = createLoggingHarness()

    await request(testApp).get('/api/health').set('X-Request-Id', 'req-health')
    await request(testApp).get('/metrics').set('X-Request-Id', 'req-metrics')

    const notFound = await request(testApp)
      .get('/api/nieistnieje')
      .set('X-Request-Id', 'req-http-404')
      .set('X-Forwarded-For', '198.51.100.88')
    expect(notFound.status).toBe(404)

    vi.spyOn(prisma.user, 'findUnique').mockRejectedValueOnce(
      Object.assign(new Error('db down'), { code: 'P1001' })
    )
    const serverErr = await request(testApp)
      .post('/api/auth/login')
      .set('X-Request-Id', 'req-http-503')
      .set('X-Forwarded-For', '198.51.100.88')
      .send({ email: 'awaria@secretgoals.pl', password: 'HasloAwarii1' })
    expect(serverErr.status).toBe(503)

    const logs = parsedLogs()
    expect(logs.find((l) => l.requestId === 'req-health')).toBeUndefined()
    expect(logs.find((l) => l.requestId === 'req-metrics')).toBeUndefined()

    const warnHttp = logs.find((l) => l.requestId === 'req-http-404' && l.res?.statusCode === 404)
    expect(warnHttp).toMatchObject({
      level: 40,
      requestId: 'req-http-404',
      req: { method: 'GET', url: '/api/nieistnieje' },
      res: { statusCode: 404 },
    })

    const errorHttp = logs.find((l) => l.requestId === 'req-http-503' && l.res?.statusCode === 503)
    expect(errorHttp).toMatchObject({
      level: 50,
      requestId: 'req-http-503',
      req: { method: 'POST', url: '/api/auth/login' },
      res: { statusCode: 503 },
    })

    const raw = allRaw()
    expect(raw).not.toContain('198.51.100.88')
    expect(raw).not.toContain('remoteAddress')
    expect(raw).not.toContain('awaria@secretgoals.pl')
    expect(raw).not.toContain('HasloAwarii1')
  })
})
