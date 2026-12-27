import { COMMENT_MAX_LENGTH, type FeedFilter, type FeedPost, type PostType } from '../api/community'
import { CATEGORY_LABELS, TYPE_LABELS, type MilestoneKey } from '../api/goals'
import {
  addDaysToDay,
  daysWord,
  formatPln,
  formatTargetDate,
  getTodayDay,
  milestoneHeadline,
  pluralDays,
  weeksWord,
} from './progressFormat'

export interface FeedFilterTab {
  id: FeedFilter
  label: string
}

export const FEED_FILTER_TABS: readonly FeedFilterTab[] = [
  { id: 'all', label: 'Dla Ciebie' },
  { id: 'similar', label: 'Podobne cele' },
  { id: 'milestones', label: 'Kamienie milowe' },
  { id: 'guides', label: 'Poradniki' },
]

const VALID_FILTERS = new Set<string>(FEED_FILTER_TABS.map((t) => t.id))

/** Bezpiecznie odczytuje parametr ?filter= z URL (domyślnie „all”). */
export function parseFeedFilterParam(value: string | null): FeedFilter {
  if (value && VALID_FILTERS.has(value)) {
    return value as FeedFilter
  }
  return 'all'
}

/** Walidacja treści komentarza po stronie klienta (spójna z ADR-009 i serwerem). */
export function validateCommentContent(raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return 'Wpisz treść komentarza'
  }
  if (trimmed.length > COMMENT_MAX_LENGTH) {
    return `Komentarz może mieć najwyżej ${COMMENT_MAX_LENGTH} znaków`
  }
  return null
}

/** Zwraca przyjazny czas względny po polsku dla znacznika ISO 8601. */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const diffMs = now.getTime() - date.getTime()
  const diffSec = Math.floor(diffMs / 1000)

  if (diffSec < 60) return 'przed chwilą'

  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} min temu`

  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `${diffHours} godz. temu`

  const today = getTodayDay(now)
  const dateDay = getTodayDay(date)
  if (dateDay === addDaysToDay(today, -1)) return 'wczoraj'

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays} dni temu`

  return formatTargetDate(dateDay)
}

/** Token tła karty wpisu zgodny z client/src/index.css i DESIGN_SYSTEM.md. */
export const POST_BG_CLASSES: Record<PostType, string> = {
  milestone: 'bg-post-milestone',
  guide: 'bg-post-guide',
  progress: 'bg-post-checkin',
  goal: 'bg-post-goal',
}

export interface MilestoneHero {
  value: string
  unit: string
}

export interface PostProgressDisplay {
  percent: number
  label: string
}

export interface PostCardPresentation {
  bgClass: string
  tag: string
  hero: MilestoneHero | null
  title: string
  body: string | null
  progress: PostProgressDisplay | null
  meta: string
  commentsSubject: string
  isCompletedGoal: boolean
}

function getMilestoneHero(key: MilestoneKey | null): MilestoneHero | null {
  if (!key) return null
  if (key === 'completed') {
    return { value: '100%', unit: 'celu' }
  }
  const [prefix, raw] = key.split('_')
  const num = Number(raw)
  if (!Number.isFinite(num)) return null
  if (prefix === 'streak') return { value: String(num), unit: daysWord(num) }
  if (prefix === 'amount') return { value: `${num}%`, unit: 'celu' }
  if (prefix === 'weeks') return { value: String(num), unit: weeksWord(num) }
  return null
}

function getGoalProgressDisplay(post: FeedPost): PostProgressDisplay | null {
  const goal = post.goal
  if (!goal) return null

  const { stats, type, targetValue } = goal

  if (type === 'amount' && targetValue !== null && stats.percent !== null) {
    const percent = Math.max(0, Math.min(100, Math.round(stats.percent)))
    const total = stats.total ?? 0
    return {
      percent,
      label: `${formatPln(total)} / ${formatPln(targetValue)} (${percent}%)`,
    }
  }

  if (type === 'weekly_count' && targetValue !== null && stats.thisWeekCount !== null) {
    const percent = Math.max(
      0,
      Math.min(100, Math.round((stats.thisWeekCount / targetValue) * 100))
    )
    return {
      percent,
      label: `${stats.thisWeekCount} / ${targetValue} w tym tygodniu`,
    }
  }

  return null
}

function formatEntryContext(post: FeedPost): string | null {
  if (!post.entry) return null
  switch (post.entry.kind) {
    case 'done':
      return 'Dzień zaliczony'
    case 'slip':
      return 'Potknięcie'
    case 'deposit':
      return `Wpłata +${formatPln(post.entry.value)}`
    case 'session':
      return 'Zaliczone (+1)'
  }
}

/** Buduje spójne dane prezentacyjne karty wpisu z kontraktu FeedPost (ADR-023). */
export function getPostCardPresentation(
  post: FeedPost,
  now: Date = new Date()
): PostCardPresentation {
  const bgClass = POST_BG_CLASSES[post.type]
  const relativeTime = formatRelativeTime(post.createdAt, now)
  const categoryLabel = post.goal?.category ? CATEGORY_LABELS[post.goal.category] : null
  const isCompletedGoal = post.goal?.status === 'completed'

  if (post.type === 'milestone') {
    const hero = getMilestoneHero(post.milestone)
    const goalTitle =
      post.goal?.title ?? (post.milestone ? milestoneHeadline(post.milestone) : 'Kamień milowy')
    const defaultBody = post.milestone
      ? `Osiągnięty próg: ${milestoneHeadline(post.milestone)}.`
      : null
    return {
      bgClass,
      tag: categoryLabel ? `Kamień milowy · ${categoryLabel}` : 'Kamień milowy',
      hero,
      title: goalTitle,
      body: post.content ?? defaultBody,
      progress: getGoalProgressDisplay(post),
      meta: `automatyczny post · ${relativeTime}`,
      commentsSubject: goalTitle,
      isCompletedGoal,
    }
  }

  if (post.type === 'guide') {
    const rawContent = post.content?.trim() ?? ''
    const lines = rawContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    const hasSeparateTitle = lines.length > 1
    const title = hasSeparateTitle ? lines[0]! : 'Poradnik zespołu'
    const body = hasSeparateTitle ? lines.slice(1).join('\n') : rawContent || null

    return {
      bgClass,
      tag: post.category ? `Poradnik · ${CATEGORY_LABELS[post.category]}` : 'Poradnik',
      hero: null,
      title,
      body,
      progress: null,
      meta: [
        post.author.isOfficial ? 'oficjalne konto' : 'poradnik',
        relativeTime,
        post.media?.credit,
      ]
        .filter(Boolean)
        .join(' · '),
      commentsSubject: title,
      isCompletedGoal: false,
    }
  }

  if (post.type === 'progress') {
    const goalTitle = post.goal?.title ?? 'Meldunek postępu'
    const streakDay =
      post.goal?.type === 'daily_streak' &&
      post.goal.stats.currentStreak !== null &&
      post.goal.stats.currentStreak > 0
        ? `Dzień ${post.goal.stats.currentStreak}`
        : null
    const tagSuffix = streakDay ?? categoryLabel
    const entryContext = formatEntryContext(post)

    return {
      bgClass,
      tag: tagSuffix ? `Meldunek · ${tagSuffix}` : 'Meldunek',
      hero: null,
      title: goalTitle,
      body: post.content ?? entryContext,
      progress: getGoalProgressDisplay(post),
      meta: post.goal ? `cel: ${post.goal.title} · ${relativeTime}` : `meldunek · ${relativeTime}`,
      commentsSubject: goalTitle,
      isCompletedGoal,
    }
  }

  // type === 'goal'
  const goalTitle = post.goal?.title ?? 'Nowy cel'
  const typeLabel = post.goal ? TYPE_LABELS[post.goal.type] : null
  const streakSummary =
    post.goal?.type === 'daily_streak' &&
    post.goal.stats.currentStreak !== null &&
    post.goal.stats.currentStreak > 0
      ? `Aktualna seria: ${pluralDays(post.goal.stats.currentStreak)}.`
      : null

  const fallbackBody =
    post.content ??
    streakSummary ??
    (typeLabel ? `${typeLabel} — cel publiczny w Społeczności.` : null)

  return {
    bgClass,
    tag: categoryLabel ? `Nowy cel · ${categoryLabel}` : 'Nowy cel',
    hero: null,
    title: goalTitle,
    body: fallbackBody,
    progress: getGoalProgressDisplay(post),
    meta: `cel jako post · ${relativeTime}`,
    commentsSubject: goalTitle,
    isCompletedGoal,
  }
}

/** Komunikat dla pustego feedu dopasowany do aktywnego filtra. */
export function getEmptyFeedCopy(filter: FeedFilter): { title: string; description: string } {
  switch (filter) {
    case 'similar':
      return {
        title: 'Nic tu jeszcze nie ma',
        description:
          'Nikt z podobnym celem nie dodał jeszcze wpisu albo nie masz aktywnego celu z kategorią.',
      }
    case 'milestones':
      return {
        title: 'Brak kamieni milowych',
        description:
          'Gdy ktoś z publicznym celem osiągnie pierwszy próg, jego wpis pojawi się tutaj.',
      }
    case 'guides':
      return {
        title: 'Brak poradników',
        description:
          'Nie ma jeszcze opublikowanych poradników. Sprawdź wszystkie wpisy Społeczności.',
      }
    case 'all':
      return {
        title: 'Nic tu jeszcze nie ma',
        description:
          'Gdy pojawi się pierwszy publiczny cel, meldunek albo kamień milowy, zobaczysz go tutaj.',
      }
  }
}
