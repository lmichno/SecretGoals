// Dane testowe do demonstracji (ADR-010). Uruchomienie: npm run prisma:seed
// Skrypt można odpalać wielokrotnie: konto demo jest tworzone tylko raz.
import { hash } from 'bcryptjs'
import { addDays, dayToDate, todayInAppZone, weekStart } from '../src/domain/days.js'
import prisma from '../src/prisma.js'

const DEMO_EMAIL = 'demo@secretgoals.pl'
const DEMO_PASSWORD = 'demo1234'

async function main() {
  const demo = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: {
      email: DEMO_EMAIL,
      passwordHash: await hash(DEMO_PASSWORD, 10),
      alias: 'CichyLis42',
    },
  })

  const team = await prisma.user.upsert({
    where: { alias: 'ZespolSecretGoals' },
    update: {},
    create: { alias: 'ZespolSecretGoals', role: 'team' },
  })

  const goalsCount = await prisma.goal.count({ where: { userId: demo.id } })
  if (goalsCount === 0) {
    await prisma.goal.create({
      data: {
        userId: demo.id,
        title: 'Codzienne czytanie',
        description: '20 minut czytania każdego dnia',
        type: 'daily_streak',
        category: 'inne',
        // Publiczny cel ma swój wpis w Społeczności (ADR-011), tak jak przy POST /api/goals
        posts: { create: { type: 'goal', authorId: demo.id } },
      },
    })
  }

  await seedProgressGoals(demo.id)
  await seedCommunity(demo.id)
  await seedGuides(team.id)

  console.info(`Seed gotowy. Konto demo: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`)
}

/**
 * Cele demo z historią postępu (US03), żeby frontend miał na czym pokazać serię, dzień do
 * uzupełnienia, pasek kwoty i licznik tygodnia. Daty liczymy od dnia uruchomienia seeda.
 * Każdy cel powstaje tylko raz (po tytule); posty jak w serwisie postępu (ADR-019).
 */
async function seedProgressGoals(userId: string) {
  const today = todayInAppZone()
  const day = (n: number) => dayToDate(addDays(today, n))
  const exists = async (title: string) =>
    (await prisma.goal.count({ where: { userId, title } })) > 0

  if (!(await exists('Zero nikotyny'))) {
    // 18 dni serii (dziś−19 … dziś−2), wczoraj do uzupełnienia
    const goal = await prisma.goal.create({
      data: {
        userId,
        title: 'Zero nikotyny',
        description: 'Rzucam po 8 latach. Najgorzej po kawie.',
        type: 'daily_streak',
        category: 'nalog',
        createdAt: day(-20),
        posts: { create: { type: 'goal', authorId: userId, createdAt: day(-20) } },
      },
    })
    for (let n = -19; n <= -2; n++) {
      const entry = await prisma.progressEntry.create({
        data: { goalId: goal.id, day: day(n), kind: 'done', createdAt: day(n) },
      })
      if (n === -13) {
        await prisma.post.create({
          data: {
            type: 'milestone',
            milestone: 'streak_7',
            authorId: userId,
            goalId: goal.id,
            progressEntryId: entry.id,
            content: 'Tydzień bez papierosa. Nie wierzyłem, że dam radę.',
            createdAt: day(n),
          },
        })
      }
    }
  }

  if (!(await exists('Spłacić kartę kredytową'))) {
    // 4 wpłaty po 800 zł co tydzień: 3200 z 8000 zł (40%), próg 25% przy trzeciej wpłacie
    const goal = await prisma.goal.create({
      data: {
        userId,
        title: 'Spłacić kartę kredytową',
        type: 'amount',
        category: 'finanse',
        targetValue: 8000,
        targetDate: dayToDate(addDays(today, 210)),
        createdAt: day(-25),
        posts: { create: { type: 'goal', authorId: userId, createdAt: day(-25) } },
      },
    })
    for (const [i, n] of [-21, -14, -7, 0].entries()) {
      const entry = await prisma.progressEntry.create({
        data: { goalId: goal.id, day: day(n), kind: 'deposit', value: 800, createdAt: day(n) },
      })
      if (i === 2) {
        await prisma.post.create({
          data: {
            type: 'milestone',
            milestone: 'amount_25',
            authorId: userId,
            goalId: goal.id,
            progressEntryId: entry.id,
            createdAt: day(n),
          },
        })
      }
    }
  }

  if (!(await exists('Bieganie 3 razy w tygodniu'))) {
    // 5 poprzednich tygodni po 3 treningi, w bieżącym jeden: seria 5 tygodni (cel prywatny)
    const monday = weekStart(today)
    const goal = await prisma.goal.create({
      data: {
        userId,
        title: 'Bieganie 3 razy w tygodniu',
        type: 'weekly_count',
        category: 'sport',
        targetValue: 3,
        isPublic: false,
        createdAt: dayToDate(addDays(monday, -35)),
      },
    })
    const days = [1, 2, 3, 4, 5].flatMap((w) => [0, 2, 4].map((k) => addDays(monday, -7 * w + k)))
    days.push(monday)
    await prisma.progressEntry.createMany({
      data: days.map((d) => ({ goalId: goal.id, day: dayToDate(d), kind: 'session' })),
    })
  }
}

/**
 * Społeczność (US04): drugie konto (bez logowania) z publicznym celem w kategorii „nalog”, żeby
 * feed i filtr „Podobne cele” nie były puste, komentarze i wsparcie w obie strony, poradnik
 * zespołu. Tworzone tylko raz (po aliasie drugiego konta).
 */
async function seedCommunity(demoId: string) {
  const exists = await prisma.user.count({ where: { alias: 'WytrwalyBobr7' } })
  if (exists > 0) return

  const today = todayInAppZone()
  const day = (n: number) => dayToDate(addDays(today, n))
  const bobr = await prisma.user.create({ data: { alias: 'WytrwalyBobr7' } })

  const goal = await prisma.goal.create({
    data: {
      userId: bobr.id,
      title: 'Rzucam e-papierosa',
      type: 'daily_streak',
      category: 'nalog',
      createdAt: day(-10),
      posts: { create: { type: 'goal', authorId: bobr.id, createdAt: day(-10) } },
    },
  })
  let reportId = ''
  for (let n = -9; n <= 0; n++) {
    const shared = n === 0
    const entry = await prisma.progressEntry.create({
      data: {
        goalId: goal.id,
        day: day(n),
        kind: 'done',
        note: shared ? 'Dzień 10. Rano kryzys, ale przeczekałem 10 minut i minęło.' : null,
        isShared: shared,
        createdAt: day(n),
      },
    })
    if (n === -3) {
      await prisma.post.create({
        data: {
          type: 'milestone',
          milestone: 'streak_7',
          authorId: bobr.id,
          goalId: goal.id,
          progressEntryId: entry.id,
          createdAt: day(n),
        },
      })
    }
    if (shared) {
      const post = await prisma.post.create({
        data: {
          type: 'progress',
          authorId: bobr.id,
          goalId: goal.id,
          progressEntryId: entry.id,
          content: entry.note,
        },
      })
      reportId = post.id
    }
  }

  // Meldunek drugiego konta: komentarz i wsparcie od konta demo
  await prisma.comment.create({
    data: {
      postId: reportId,
      authorId: demoId,
      content: 'U mnie też poranki są najgorsze. Trzymam kciuki!',
    },
  })
  await prisma.support.create({ data: { postId: reportId, userId: demoId } })

  // Kamień milowy konta demo (seria 7 dni): komentarz i wsparcie od drugiego konta
  const demoMilestone = await prisma.post.findFirst({
    where: { authorId: demoId, type: 'milestone', milestone: 'streak_7' },
  })
  if (demoMilestone) {
    await prisma.comment.create({
      data: {
        postId: demoMilestone.id,
        authorId: bobr.id,
        content: 'Tydzień to już dużo. Szacunek!',
      },
    })
    await prisma.support.create({ data: { postId: demoMilestone.id, userId: bobr.id } })
  }
}

/**
 * Poradniki zespołu (ADR-011, US04): dodawane idempotentnie po treści,
 * żeby można było wielokrotnie uruchamiać seed także na istniejącej bazie.
 */
async function seedGuides(teamId: string) {
  const today = todayInAppZone()
  const day = (n: number) => dayToDate(addDays(today, n))

  const guides: Array<{ content: string; createdAt: Date }> = [
    {
      content:
        'Głód nikotynowy mija zwykle po kilku minutach. Pomaga szklanka zimnej wody i krótki spacer.',
      createdAt: day(-1),
    },
    {
      content: [
        'Zasada 48 godzin przy impulsywnych zakupach',
        '1. Dodaj rzecz do koszyka i zamknij kartę na dwa dni.',
        '2. Po 48 godzinach zapytaj siebie, czy nadal tego chcesz.',
        '3. Kwotę, której nie wydałeś, od razu przelej na ratę albo oszczędności.',
      ].join('\n'),
      createdAt: day(-2),
    },
    {
      content: [
        'Co robić, gdy przychodzi fala głodu',
        '1. Wstań i zmień miejsce, choćby na minutę.',
        '2. Powiedz sobie: „mogę, ale za 10 minut”.',
        '3. Zapisz krótki meldunek — nawet jedno zdanie pomaga przeczekać kryzys.',
      ].join('\n'),
      createdAt: day(-3),
    },
    {
      content: [
        'Potknięcie to nie powrót do zera',
        'Jednego gorszego dnia nie traktuj jako końca celu. Zapisz potknięcie bez obwiniania się, sprawdź co je wywołało i następnego dnia wróć do małego kroku.',
      ].join('\n'),
      createdAt: day(-4),
    },
  ]

  for (const guide of guides) {
    const exists = await prisma.post.count({
      where: { authorId: teamId, type: 'guide', content: guide.content },
    })
    if (exists === 0) {
      await prisma.post.create({
        data: {
          type: 'guide',
          authorId: teamId,
          content: guide.content,
          createdAt: guide.createdAt,
        },
      })
    }
  }
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
