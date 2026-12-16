/**
 * Generator danych obciążeniowych do osobnej bazy PostgreSQL (domyślnie secretgoals_perf).
 * Tworzy/czyści bazę z migracji (nie rusza bazy dev ani test), generuje 293 konta,
 * 910 celów, ok. 24 tys. wpisów postępu oraz konta o rozmiarze historii S / M / L.
 * Zapisuje metadane potrzebne scenariuszom k6 w server/perf/.perf-manifest.json.
 */
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PrismaPg } from '@prisma/adapter-pg'
import { hash } from 'bcryptjs'
import { Client } from 'pg'
import { addDays, dayToDate, todayInAppZone } from '../src/domain/days.js'
import { PrismaClient } from '../src/generated/prisma/client.js'

const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url))
const PERF_DB_URL =
  process.env.PERF_DATABASE_URL ??
  'postgresql://secretgoals:secretgoals@localhost:5432/secretgoals_perf'
const MANIFEST_PATH = fileURLToPath(new URL('./.perf-manifest.json', import.meta.url))

const PERF_PASSWORD = 'PerfPassword123!'
const POOL_USERS_COUNT = 250
const WRITER_USERS_COUNT = 20
const PROGRESS_USERS_COUNT = 20
const CATEGORIES = ['nalog', 'finanse', 'sport', 'kariera', 'zdrowie', 'inne'] as const

interface VolumeProfile {
  email: string
  goalId: string
  entriesPerGoal: number
  totalEntries: number
  supportersPerGoal: number
}

export interface PerfManifest {
  seededAt: string
  password: string
  dbStats: {
    users: number
    goals: number
    progressEntries: number
    posts: number
    supports: number
  }
  poolUsers: string[]
  writerUsers: string[]
  progressUsers: Array<{ email: string; goalId: string }>
  volumeProfiles: {
    small: VolumeProfile
    medium: VolumeProfile
    large: VolumeProfile
  }
}

async function ensurePerfDatabaseExists() {
  const parsed = new URL(PERF_DB_URL)
  const dbName = parsed.pathname.replace(/^\//, '')
  if (!dbName || !/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Nieprawidłowa nazwa bazy danych w PERF_DATABASE_URL: "${dbName}"`)
  }

  const adminUrl = new URL(PERF_DB_URL)
  adminUrl.pathname = '/postgres'

  const client = new Client({ connectionString: adminUrl.toString() })
  await client.connect()
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE "${dbName}"`)
    }
  } catch (err: unknown) {
    const code = (err as { code?: string }).code
    if (code !== '42P04' && code !== '23505') throw err
  } finally {
    await client.end()
  }
}

async function resetPerfDatabase() {
  await ensurePerfDatabaseExists()
  execSync('npx prisma migrate deploy', {
    cwd: SERVER_DIR,
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: PERF_DB_URL },
  })
  const client = new Client({ connectionString: PERF_DB_URL })
  await client.connect()
  try {
    await client.query('TRUNCATE TABLE "User" CASCADE')
  } finally {
    await client.end()
  }
}

async function seedVolumeAccount(
  prisma: PrismaClient,
  params: {
    email: string
    alias: string
    passwordHash: string
    entriesPerGoal: number
    supportersPerGoal: number
    supporterIds: string[]
    today: string
  }
): Promise<VolumeProfile> {
  const { email, alias, passwordHash, entriesPerGoal, supportersPerGoal, supporterIds, today } =
    params
  const userId = randomUUID()
  await prisma.user.create({ data: { id: userId, email, passwordHash, alias } })

  const goalTemplates: Array<{
    title: string
    type: 'amount' | 'daily_streak' | 'weekly_count'
    category: (typeof CATEGORIES)[number]
    targetValue: number | null
  }> = [
    { title: 'Poduszka finansowa', type: 'amount', category: 'finanse', targetValue: 10_000_000 },
    { title: 'Codzienne czytanie', type: 'daily_streak', category: 'inne', targetValue: null },
    { title: 'Bez cukru', type: 'daily_streak', category: 'zdrowie', targetValue: null },
    { title: 'Treningi siłowe', type: 'weekly_count', category: 'sport', targetValue: 4 },
    { title: 'Nauka języka', type: 'daily_streak', category: 'kariera', targetValue: null },
  ]

  const goalIds: string[] = []
  const postRows: Array<{
    id: string
    authorId: string
    type: string
    goalId: string
    content: string | null
    createdAt: Date
  }> = []
  const entryRows: Array<{
    goalId: string
    day: Date
    kind: string
    value: number
    note: string | null
    isShared: boolean
    createdAt: Date
  }> = []
  const supportRows: Array<{ postId: string; userId: string }> = []

  const createdDate = dayToDate(addDays(today, -(entriesPerGoal + 10)))

  for (const [idx, tpl] of goalTemplates.entries()) {
    const goalId = randomUUID()
    goalIds.push(goalId)
    await prisma.goal.create({
      data: {
        id: goalId,
        userId,
        title: `${tpl.title} (${alias})`,
        description: 'Cel testowy wygenerowany na potrzeby pomiarów rozmiaru danych.',
        type: tpl.type,
        category: tpl.category,
        targetValue: tpl.targetValue,
        isPublic: true,
        status: 'active',
        createdAt: createdDate,
      },
    })

    const postId = randomUUID()
    postRows.push({
      id: postId,
      authorId: userId,
      type: 'goal',
      goalId,
      content: null,
      createdAt: createdDate,
    })

    for (let s = 0; s < supportersPerGoal && s < supporterIds.length; s++) {
      supportRows.push({ postId, userId: supporterIds[s]! })
    }

    for (let e = 0; e < entriesPerGoal; e++) {
      // Wpisy cofamy od wczoraj (n = -1, -2, ...), żeby dzisiejszy dzień był wolny
      const entryDate = dayToDate(addDays(today, -(e + 1)))
      const kind =
        tpl.type === 'amount' ? 'deposit' : tpl.type === 'weekly_count' ? 'session' : 'done'
      entryRows.push({
        goalId,
        day: entryDate,
        kind,
        value: tpl.type === 'amount' ? 50 : 1,
        note: e % 5 === 0 ? `Notatka do wpisu #${e + 1} dla celu ${idx + 1}` : null,
        isShared: false,
        createdAt: entryDate,
      })
    }
  }

  await prisma.post.createMany({ data: postRows })
  // Dzielimy większe paczki wpisów na porcje po 1000 wierszy
  const BATCH_SIZE = 1000
  for (let i = 0; i < entryRows.length; i += BATCH_SIZE) {
    await prisma.progressEntry.createMany({ data: entryRows.slice(i, i + BATCH_SIZE) })
  }
  if (supportRows.length > 0) {
    await prisma.support.createMany({ data: supportRows })
  }

  return {
    email,
    goalId: goalIds[0]!,
    entriesPerGoal,
    totalEntries: entryRows.length,
    supportersPerGoal,
  }
}

async function main() {
  const startedAt = Date.now()
  console.info('[perf:seed] Resetuję bazę wydajnościową PostgreSQL i nakładam migracje...')
  await resetPerfDatabase()

  const adapter = new PrismaPg({ connectionString: PERF_DB_URL })
  const prisma = new PrismaClient({ adapter })

  try {
    // Jeden hash bcrypt cost 10 współdzielony przez konta testowe: przyspiesza seeda ~200x,
    // a podczas POST /api/auth/login bcrypt.compare nadal wykonuje pełne obliczenie cost 10.
    const passwordHash = await hash(PERF_PASSWORD, 10)
    const today = todayInAppZone()
    const createdAtBase = dayToDate(addDays(today, -60))

    // 1. Pula 250 standardowych użytkowników z 3-4 aktywnymi celami i historią wpisów
    const poolUserRecords: Array<{
      id: string
      email: string
      passwordHash: string
      alias: string
    }> = []
    for (let i = 1; i <= POOL_USERS_COUNT; i++) {
      const num = String(i).padStart(3, '0')
      poolUserRecords.push({
        id: randomUUID(),
        email: `perf-user-${num}@secretgoals.perf`,
        passwordHash,
        alias: `PerfUser${num}`,
      })
    }
    await prisma.user.createMany({ data: poolUserRecords })

    const poolGoals: Array<{
      id: string
      userId: string
      title: string
      description: string
      type: string
      category: string
      targetValue: number | null
      isPublic: boolean
      status: string
      createdAt: Date
    }> = []
    const poolPosts: Array<{
      id: string
      authorId: string
      type: string
      goalId: string
      createdAt: Date
    }> = []
    const poolEntries: Array<{
      goalId: string
      day: Date
      kind: string
      value: number
      note: string | null
      isShared: boolean
      createdAt: Date
    }> = []

    for (const [uIdx, u] of poolUserRecords.entries()) {
      const goalsForUser = 3 + (uIdx % 2) // 3 lub 4 cele (razem ~875 celów)
      for (let g = 0; g < goalsForUser; g++) {
        const goalId = randomUUID()
        const type = g === 0 ? 'daily_streak' : g === 1 ? 'amount' : 'weekly_count'
        const targetValue = type === 'amount' ? 5000 : type === 'weekly_count' ? 3 : null
        const category = CATEGORIES[(uIdx + g) % CATEGORIES.length]!
        const isPublic = g % 3 !== 2

        poolGoals.push({
          id: goalId,
          userId: u.id,
          title: `Cel ${g + 1} użytkownika ${uIdx + 1}`,
          description: 'Przykładowy cel w bazie wydajnościowej SecretGoals.',
          type,
          category,
          targetValue,
          isPublic,
          status: 'active',
          createdAt: createdAtBase,
        })

        if (isPublic) {
          poolPosts.push({
            id: randomUUID(),
            authorId: u.id,
            type: 'goal',
            goalId,
            createdAt: createdAtBase,
          })
        }

        const entriesCount = 15 + ((uIdx + g) % 10)
        const kind = type === 'amount' ? 'deposit' : type === 'weekly_count' ? 'session' : 'done'
        for (let e = 1; e <= entriesCount; e++) {
          const entryDate = dayToDate(addDays(today, -e))
          poolEntries.push({
            goalId,
            day: entryDate,
            kind,
            value: type === 'amount' ? 100 : 1,
            note: e % 4 === 0 ? `Wpis postępu nr ${e}` : null,
            isShared: false,
            createdAt: entryDate,
          })
        }
      }
    }

    await prisma.goal.createMany({ data: poolGoals })
    await prisma.post.createMany({ data: poolPosts })
    const BATCH_SIZE = 1000
    for (let i = 0; i < poolEntries.length; i += BATCH_SIZE) {
      await prisma.progressEntry.createMany({ data: poolEntries.slice(i, i + BATCH_SIZE) })
    }

    // 2. Pula 20 kont dla testu zapisu celów (0 aktywnych celów na start, bez kolizji z limitem 5)
    const writerUserRecords: Array<{
      id: string
      email: string
      passwordHash: string
      alias: string
    }> = []
    for (let i = 1; i <= WRITER_USERS_COUNT; i++) {
      const num = String(i).padStart(2, '0')
      writerUserRecords.push({
        id: randomUUID(),
        email: `perf-writer-${num}@secretgoals.perf`,
        passwordHash,
        alias: `PerfWriter${num}`,
      })
    }
    await prisma.user.createMany({ data: writerUserRecords })

    // 3. Pula 20 kont dla testu US03 (każde z dedykowanym celem kwotowym i 50 wpisami historii)
    const progressUsers: Array<{ email: string; goalId: string }> = []
    const progressUserRows: Array<{
      id: string
      email: string
      passwordHash: string
      alias: string
    }> = []
    const progressGoalRows: Array<{
      id: string
      userId: string
      title: string
      type: string
      category: string
      targetValue: number
      isPublic: boolean
      status: string
      createdAt: Date
    }> = []
    const progressPostRows: Array<{
      id: string
      authorId: string
      type: string
      goalId: string
      createdAt: Date
    }> = []
    const progressEntryRows: Array<{
      goalId: string
      day: Date
      kind: string
      value: number
      note: string | null
      isShared: boolean
      createdAt: Date
    }> = []

    for (let i = 1; i <= PROGRESS_USERS_COUNT; i++) {
      const num = String(i).padStart(2, '0')
      const userId = randomUUID()
      const goalId = randomUUID()
      const email = `perf-progress-${num}@secretgoals.perf`

      progressUserRows.push({ id: userId, email, passwordHash, alias: `PerfProgress${num}` })
      progressGoalRows.push({
        id: goalId,
        userId,
        title: `Fundusz awaryjny ${num}`,
        type: 'amount',
        category: 'finanse',
        targetValue: 1_000_000,
        isPublic: true,
        status: 'active',
        createdAt: createdAtBase,
      })
      progressPostRows.push({
        id: randomUUID(),
        authorId: userId,
        type: 'goal',
        goalId,
        createdAt: createdAtBase,
      })
      for (let e = 1; e <= 50; e++) {
        const entryDate = dayToDate(addDays(today, -e))
        progressEntryRows.push({
          goalId,
          day: entryDate,
          kind: 'deposit',
          value: 50,
          note: e % 3 === 0 ? `Wpłata #${e}` : null,
          isShared: false,
          createdAt: entryDate,
        })
      }
      progressUsers.push({ email, goalId })
    }

    await prisma.user.createMany({ data: progressUserRows })
    await prisma.goal.createMany({ data: progressGoalRows })
    await prisma.post.createMany({ data: progressPostRows })
    await prisma.progressEntry.createMany({ data: progressEntryRows })

    // 4. Trzy konta o kontrolowanym rozmiarze danych (S / M / L) do badania skalowalności rozmiaru
    const supporterIds = poolUserRecords.slice(0, 120).map((u) => u.id)
    const small = await seedVolumeAccount(prisma, {
      email: 'perf-vol-s@secretgoals.perf',
      alias: 'PerfVolSmall',
      passwordHash,
      entriesPerGoal: 10,
      supportersPerGoal: 5,
      supporterIds,
      today,
    })
    const medium = await seedVolumeAccount(prisma, {
      email: 'perf-vol-m@secretgoals.perf',
      alias: 'PerfVolMedium',
      passwordHash,
      entriesPerGoal: 200,
      supportersPerGoal: 25,
      supporterIds,
      today,
    })
    const large = await seedVolumeAccount(prisma, {
      email: 'perf-vol-l@secretgoals.perf',
      alias: 'PerfVolLarge',
      passwordHash,
      entriesPerGoal: 1000,
      supportersPerGoal: 100,
      supporterIds,
      today,
    })

    const [users, goals, progressEntries, posts, supports] = await Promise.all([
      prisma.user.count(),
      prisma.goal.count(),
      prisma.progressEntry.count(),
      prisma.post.count(),
      prisma.support.count(),
    ])

    const manifest: PerfManifest = {
      seededAt: new Date().toISOString(),
      password: PERF_PASSWORD,
      dbStats: { users, goals, progressEntries, posts, supports },
      poolUsers: poolUserRecords.map((u) => u.email),
      writerUsers: writerUserRecords.map((u) => u.email),
      progressUsers,
      volumeProfiles: { small, medium, large },
    }

    writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8')
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2)
    console.info(
      `[perf:seed] Gotowe w ${elapsedSec}s — użytkownicy: ${users}, cele: ${goals}, wpisy: ${progressEntries}, posty: ${posts}, wsparcia: ${supports}.`
    )
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error('[perf:seed] Błąd podczas generowania bazy wydajnościowej:', err)
  process.exitCode = 1
})
