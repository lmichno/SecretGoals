import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import type { PostMedia } from '../../api/community'
import { usePrefersReducedMotion } from '../../lib/motion'
import { cn } from '../ui'

interface PostMediaLayerProps {
  media: PostMedia
  isActive: boolean
  /** Mocniejsze przyciemnienie pod rozwiniętym opisem. */
  dimmed: boolean
}

/**
 * Obraz ma zawsze pełną szerokość karty i zaczyna się od góry, więc napisy w rolce nie tracą boków.
 * Gdy karta jest wyższa niż 9:16 (telefony), dół obrazu przechodzi w tło pod opisem.
 */
const MEDIA_CLASS =
  'absolute inset-x-0 top-0 aspect-[9/16] w-full object-cover mask-b-from-75% mask-b-to-100%'

/**
 * Rolka gra tylko na aktywnym slajdzie, w pętli i bez dźwięku (pliki nie mają ścieżki audio).
 * Dotknięcie pauzuje. Przy ograniczonym ruchu nie startuje sama (WCAG 2.2.2).
 */
function ReelPlayer({ media, isActive }: { media: PostMedia; isActive: boolean }) {
  const reducedMotion = usePrefersReducedMotion()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (!isActive) {
      video.pause()
    } else if (!reducedMotion) {
      // Przeglądarka może odmówić autoodtwarzania (np. oszczędzanie energii); zostaje przycisk
      video.play().catch(() => undefined)
    }
  }, [isActive, reducedMotion])

  const toggle = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) video.play().catch(() => undefined)
    else video.pause()
  }

  return (
    <>
      <video
        ref={videoRef}
        src={media.url}
        poster={media.posterUrl ?? undefined}
        aria-label={media.alt}
        preload={isActive ? 'auto' : 'none'}
        // Plakaty dalszych rolek czekają, aż zbliżą się do ekranu (przeglądarki bez wsparcia to pominą)
        {...(isActive ? {} : { loading: 'lazy' })}
        width={720}
        height={1280}
        muted
        loop
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className={MEDIA_CLASS}
      />
      <button
        type="button"
        aria-label={playing ? 'Wstrzymaj rolkę' : 'Odtwórz rolkę'}
        onClick={toggle}
        className="absolute inset-0 flex cursor-pointer items-center justify-center"
      >
        {!playing && (
          <span className="flex size-16 items-center justify-center rounded-full bg-bg/60 text-text">
            <Play size={28} fill="currentColor" aria-hidden="true" />
          </span>
        )}
      </button>
    </>
  )
}

/** Zdjęcie albo rolka na całą kartę wpisu, z przyciemnieniem pod tekstem (ADR-027). */
export function PostMediaLayer({ media, isActive, dimmed }: PostMediaLayerProps) {
  return (
    <div className="absolute inset-0">
      {media.kind === 'video' ? (
        <ReelPlayer media={media} isActive={isActive} />
      ) : (
        <img
          src={media.url}
          alt={media.alt}
          loading="lazy"
          decoding="async"
          className={MEDIA_CLASS}
        />
      )}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0',
          dimmed ? 'bg-bg/85' : 'bg-linear-to-t from-bg via-bg/70 via-30% to-transparent to-55%'
        )}
      />
    </div>
  )
}
