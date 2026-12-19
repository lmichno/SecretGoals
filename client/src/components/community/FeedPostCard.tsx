import { Heart, MessageCircle } from 'lucide-react'
import { motion } from 'motion/react'
import type { FeedPost } from '../../api/community'
import { enter } from '../../lib/motion'
import { getPostCardPresentation } from '../../utils/communityFormat'
import { AnimatedNumber, Avatar, Badge, cn } from '../ui'

interface FeedPostCardProps {
  post: FeedPost
  isActive: boolean
  supportPending: boolean
  onToggleSupport: (postId: string) => void
  onOpenComments: (postId: string) => void
}

/**
 * Pełnoekranowy wpis w feedzie Społeczności (Community.dc.html / DesktopCommunity.dc.html / 09-komentarze.png).
 * Tło karty pochodzi z tokenów post-* (DESIGN_SYSTEM.md), a użytkownik występuje wyłącznie pod aliasem (ADR-007).
 */
export function FeedPostCard({
  post,
  isActive,
  supportPending,
  onToggleSupport,
  onOpenComments,
}: FeedPostCardProps) {
  const presentation = getPostCardPresentation(post)
  const supportDisabled = post.isMine || supportPending

  const supportLabel = post.isMine
    ? 'Własny wpis — nie możesz go wspierać'
    : post.supportedByMe
      ? 'Cofnij wsparcie'
      : 'Wspieram'

  return (
    <article
      data-post-id={post.id}
      aria-label={`Wpis: ${presentation.title}`}
      className="relative h-full w-full shrink-0 snap-start lg:flex lg:items-end lg:justify-center lg:gap-4 lg:px-[clamp(16px,4vw,48px)] lg:py-8"
    >
      <div
        className={cn(
          'scrollbar-none flex h-full w-full flex-col justify-end overflow-y-auto px-5 pt-28 pb-7 lg:max-w-[480px] lg:rounded-sheet lg:px-8 lg:py-10',
          presentation.bgClass
        )}
      >
        <div className="flex flex-col gap-3.5 pr-[68px] lg:gap-4 lg:pr-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="self-start rounded-full bg-bg/40 px-2.5 py-1.5 text-caption font-semibold uppercase tracking-[0.05em] text-text">
              {presentation.tag}
            </span>
            {presentation.isCompletedGoal && (
              <Badge tone="accent-soft" className="text-caption">
                Ukończony
              </Badge>
            )}
          </div>

          {presentation.hero && (
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-hero font-extrabold tracking-[-0.03em] tabular-nums lg:text-[120px] lg:leading-[0.9]">
                {presentation.hero.value}
              </span>
              <span className="text-[18px] text-text-soft lg:text-[20px]">
                {presentation.hero.unit}
              </span>
            </div>
          )}

          <h2 className="m-0 font-display text-[28px] leading-[1.12] font-bold break-words text-text lg:text-[32px]">
            {presentation.title}
          </h2>

          {presentation.body && (
            <p className="m-0 text-body-lg leading-[1.5] break-words [overflow-wrap:anywhere] whitespace-pre-wrap text-text-soft lg:text-[17px] lg:leading-[1.55]">
              {presentation.body}
            </p>
          )}

          {presentation.progress && (
            <div className="flex flex-col gap-1.5">
              <div className="h-2 overflow-hidden rounded-full bg-text/15">
                <div
                  className="h-full rounded-full bg-text"
                  style={{ width: `${presentation.progress.percent}%` }}
                />
              </div>
              <span className="text-small text-text-soft">{presentation.progress.label}</span>
            </div>
          )}

          <div className="mt-1.5 flex items-center gap-2.5 lg:mt-2">
            <Avatar
              alias={post.author.alias}
              className="bg-text/15 text-text lg:size-11 lg:rounded-control"
            />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-body font-semibold text-text lg:text-body-lg">
                {post.author.alias}
                {post.isMine ? ' (Ty)' : ''}
              </span>
              <span className="truncate text-caption text-text-secondary lg:text-small">
                {presentation.meta}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute right-3 bottom-7 z-10 flex flex-col items-center gap-2 lg:static lg:pb-6">
        <motion.button
          type="button"
          disabled={supportDisabled}
          aria-pressed={post.isMine ? undefined : post.supportedByMe}
          aria-label={supportLabel}
          title={post.isMine ? 'Nie możesz wspierać własnego wpisu' : undefined}
          whileTap={supportDisabled ? undefined : { scale: 0.94 }}
          transition={enter('fast')}
          onClick={() => onToggleSupport(post.id)}
          className={cn(
            'flex size-12 items-center justify-center rounded-tile border border-transparent lg:size-14 lg:rounded-panel',
            post.isMine
              ? 'cursor-not-allowed bg-bg/35 text-text opacity-50 lg:border-border lg:bg-surface'
              : post.supportedByMe
                ? 'cursor-pointer bg-support text-support-ink'
                : 'cursor-pointer bg-bg/35 text-text lg:border-border lg:bg-surface',
            supportPending && !post.isMine && 'cursor-wait opacity-70'
          )}
        >
          <Heart size={24} fill={post.supportedByMe ? 'currentColor' : 'none'} aria-hidden="true" />
        </motion.button>
        <span
          aria-label={`Liczba wsparć: ${post.supportCount}`}
          className="mb-1.5 text-caption font-semibold tabular-nums text-text lg:text-small"
        >
          <AnimatedNumber value={String(post.supportCount)} />
        </span>

        <motion.button
          type="button"
          aria-label="Komentarze"
          whileTap={{ scale: 0.94 }}
          transition={enter('fast')}
          onClick={() => onOpenComments(post.id)}
          className={cn(
            'flex size-12 cursor-pointer items-center justify-center rounded-tile border border-transparent bg-bg/35 text-text lg:size-14 lg:rounded-panel lg:bg-surface',
            isActive ? 'lg:border-accent lg:text-accent' : 'lg:border-border lg:text-text'
          )}
        >
          <MessageCircle size={22} aria-hidden="true" />
        </motion.button>
        <span
          aria-label={`Liczba komentarzy: ${post.commentCount}`}
          className="text-caption font-semibold tabular-nums text-text lg:text-small"
        >
          <AnimatedNumber value={String(post.commentCount)} />
        </span>
      </div>
    </article>
  )
}
