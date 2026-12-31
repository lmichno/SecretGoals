import { useId, useState } from 'react'
import { BadgeCheck, Heart, MessageCircle } from 'lucide-react'
import { motion } from 'motion/react'
import type { FeedPost } from '../../api/community'
import { enter } from '../../lib/motion'
import { getPostCardPresentation } from '../../utils/communityFormat'
import { AnimatedNumber, Avatar, Badge, cn } from '../ui'
import { MilestoneBackdrop } from './MilestoneBackdrop'
import { PostMediaLayer } from './PostMediaLayer'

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
  const [expanded, setExpanded] = useState(false)
  const bodyId = useId()
  const { media } = post
  // Przy zdjęciu i rolce opis jest zwinięty, żeby nie zasłaniał obrazu
  const collapsible = media !== null && presentation.body !== null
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
      // snap-always: nawet mocny gest zatrzymuje się na następnym wpisie, a nie kilka dalej
      className={cn(
        'relative h-full w-full shrink-0 snap-start snap-always lg:flex lg:items-end lg:justify-center lg:gap-4 lg:px-[clamp(16px,4vw,48px)] lg:py-8',
        // Bardzo wysokie okno: karta 640×1138 (9:16) zostaje na środku. cqh to wysokość feedu.
        media && 'lg:py-[max(2rem,calc((100cqh-1138px)/2))]'
      )}
    >
      <div
        className={cn(
          'relative h-full w-full overflow-hidden lg:rounded-sheet',
          // Karta ze zdjęciem lub rolką trzyma proporcje 9:16, żeby nie ucinać boków
          media
            ? 'bg-bg lg:w-[calc((100cqh-4rem)*9/16)] lg:max-w-[640px]'
            : cn('lg:max-w-[480px]', presentation.bgClass)
        )}
      >
        {media && <PostMediaLayer media={media} isActive={isActive} dimmed={expanded} />}
        {post.type === 'milestone' && (
          <MilestoneBackdrop seed={post.id} category={post.goal?.category ?? null} />
        )}
        <div
          className={cn(
            'scrollbar-none relative flex h-full w-full flex-col overflow-y-auto px-5 pt-28 pb-7 lg:px-8 lg:py-10',
            // Zwinięty opis przepuszcza dotyk do rolki pod spodem (odtwarzanie i pauza)
            media && !expanded && 'pointer-events-none'
          )}
        >
          <div className="mt-auto flex flex-col gap-3.5 pr-[68px] lg:gap-4 lg:pr-0">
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
              <p
                id={bodyId}
                className={cn(
                  'm-0 text-body-lg leading-[1.5] break-words [overflow-wrap:anywhere] whitespace-pre-wrap text-text-soft lg:text-[17px] lg:leading-[1.55]',
                  collapsible && !expanded && 'line-clamp-2'
                )}
              >
                {presentation.body}
              </p>
            )}

            {collapsible && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={bodyId}
                onClick={() => setExpanded((value) => !value)}
                className="pointer-events-auto -my-2 flex h-11 cursor-pointer items-center self-start text-ui font-semibold text-text underline underline-offset-4"
              >
                {expanded ? 'Zwiń' : 'Czytaj dalej'}
              </button>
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
              {post.author.isOfficial ? (
                <img
                  src="/favicon.svg"
                  alt=""
                  className="size-10 shrink-0 rounded-[13px] lg:size-11 lg:rounded-control"
                />
              ) : (
                <Avatar
                  alias={post.author.alias}
                  className="bg-text/15 text-text lg:size-11 lg:rounded-control"
                />
              )}
              <div className="flex min-w-0 flex-col">
                <span className="flex min-w-0 items-center gap-1.5 text-body font-semibold text-text lg:text-body-lg">
                  <span className="truncate">
                    {post.author.alias}
                    {post.isMine ? ' (Ty)' : ''}
                  </span>
                  {post.author.isOfficial && (
                    <>
                      <BadgeCheck size={18} aria-hidden="true" className="shrink-0 text-accent" />
                      <span className="sr-only">Oficjalne konto</span>
                    </>
                  )}
                </span>
                <span className="truncate text-caption text-text-secondary lg:text-small">
                  {presentation.meta}
                </span>
              </div>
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
