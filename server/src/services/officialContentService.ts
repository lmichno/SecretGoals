import { OFFICIAL_GUIDES, type OfficialGuide } from '../content/guides.js'
import prisma from '../prisma.js'

/** Nazwa oficjalnego konta. Spacja sprawia, że nie da się jej wylosować ani pomylić z aliasem. */
export const OFFICIAL_ALIAS = 'Secret Goals'
/** Alias konta zespołu sprzed ADR-027 (seed) */
const LEGACY_ALIAS = 'ZespolSecretGoals'

export function guideMediaRow(guide: OfficialGuide) {
  if (!guide.media) return null
  const base = `/media/guides/${guide.slug}`
  const isVideo = guide.media.kind === 'video'
  return {
    kind: guide.media.kind,
    url: isVideo ? `${base}.mp4` : `${base}.webp`,
    posterUrl: isVideo ? `${base}.webp` : null,
    alt: guide.media.alt,
    credit: guide.media.credit ?? null,
  }
}

/**
 * Oficjalne konto nie ma e-maila, hasła ani powiązania z Google, więc nikt się na nie nie zaloguje.
 * Stare konto zespołu dostaje nową nazwę, dzięki czemu jego wpisy zostają.
 */
async function ensureOfficialAccount(): Promise<string> {
  const existing =
    (await prisma.user.findUnique({ where: { alias: OFFICIAL_ALIAS } })) ??
    (await prisma.user.findUnique({ where: { alias: LEGACY_ALIAS } }))
  if (!existing) {
    return (await prisma.user.create({ data: { alias: OFFICIAL_ALIAS, role: 'team' } })).id
  }
  if (existing.role !== 'team') {
    throw new Error(`Alias „${existing.alias}” należy do zwykłego konta`)
  }
  if (existing.alias !== OFFICIAL_ALIAS) {
    await prisma.user.update({ where: { id: existing.id }, data: { alias: OFFICIAL_ALIAS } })
  }
  return existing.id
}

/**
 * Przenosi poradniki z src/content/guides.ts do bazy (ADR-027). Można uruchamiać wielokrotnie:
 * wpis rozpoznajemy po slug, więc poprawka treści nie kasuje komentarzy ani wsparć. Wpisu, który
 * zniknął z pliku, nie usuwamy.
 */
export async function syncOfficialContent(
  guides: readonly OfficialGuide[] = OFFICIAL_GUIDES,
  now: Date = new Date()
): Promise<number> {
  const authorId = await ensureOfficialAccount()
  const due = guides.filter((guide) => new Date(guide.publishedAt) <= now)

  for (const guide of due) {
    const data = {
      type: 'guide',
      authorId,
      content: `${guide.title}\n${guide.body}`,
      category: guide.category,
      createdAt: new Date(guide.publishedAt),
    }
    const post = await prisma.post.upsert({
      where: { slug: guide.slug },
      update: data,
      create: { slug: guide.slug, ...data },
      select: { id: true },
    })
    const media = guideMediaRow(guide)
    if (media) {
      await prisma.postMedia.upsert({
        where: { postId: post.id },
        update: media,
        create: { postId: post.id, ...media },
      })
    } else {
      await prisma.postMedia.deleteMany({ where: { postId: post.id } })
    }
  }
  return due.length
}
