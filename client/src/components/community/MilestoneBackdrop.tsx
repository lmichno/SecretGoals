import { useId, useMemo } from 'react'
import type { GoalCategory } from '../../api/goals'

interface MilestoneBackdropProps {
  /** Id wpisu: ten sam wpis ma zawsze ten sam krajobraz. */
  seed: string
  category: GoalCategory | null
}

const WIDTH = 480
const HEIGHT = 960

/** Odcień OKLCH krajobrazu. Jasność jest wspólna, więc kontrast tekstu nie zależy od kategorii. */
const CATEGORY_HUES: Record<GoalCategory, number> = {
  nalog: 160,
  finanse: 90,
  sport: 40,
  zdrowie: 200,
  kariera: 265,
  inne: 320,
}

/** Pasma od najdalszego: wysokość grzbietu, rozrzut szczytów i kolor (jasność, nasycenie). */
const RIDGES = [
  { y: 330, spread: 150, lightness: 0.43, chroma: 0.06 },
  { y: 430, spread: 120, lightness: 0.35, chroma: 0.055 },
  { y: 530, spread: 90, lightness: 0.27, chroma: 0.045 },
  { y: 640, spread: 60, lightness: 0.2, chroma: 0.03 },
] as const

/** Deterministyczny generator liczb 0–1 (FNV-1a i mulberry32). */
function createRandom(seed: string): () => number {
  let state = 2166136261
  for (let i = 0; i < seed.length; i++) {
    state = Math.imul(state ^ seed.charCodeAt(i), 16777619)
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Linia grzbietu metodą przesuwania środka: dzielimy odcinki na pół z coraz mniejszym rozrzutem. */
function ridgePath(random: () => number, y: number, spread: number): string {
  let heights = [y + (random() - 0.5) * spread, y + (random() - 0.5) * spread]
  let offset = spread
  while (heights.length < 65) {
    heights = heights.flatMap((height, i) => {
      const next = heights[i + 1]
      return next === undefined
        ? [height]
        : [height, (height + next) / 2 + (random() - 0.5) * offset]
    })
    offset *= 0.52
  }
  const step = WIDTH / (heights.length - 1)
  const line = heights.map((height, i) => `L${(i * step).toFixed(1)} ${height.toFixed(1)}`)
  return `M0 ${HEIGHT}${line.join('')}L${WIDTH} ${HEIGHT}Z`
}

/** Tło wpisu o kamieniu milowym: górski krajobraz w kolorze kategorii, inny dla każdego wpisu. */
export function MilestoneBackdrop({ seed, category }: MilestoneBackdropProps) {
  const id = useId()
  const hue = category ? CATEGORY_HUES[category] : CATEGORY_HUES.nalog

  const scene = useMemo(() => {
    const random = createRandom(seed)
    return {
      sun: { x: 90 + random() * 300, y: 170 + random() * 90, r: 26 + random() * 14 },
      stars: Array.from({ length: 26 }, () => ({
        x: random() * WIDTH,
        y: random() * 230,
        r: 0.6 + random() * 0.8,
      })),
      ridges: RIDGES.map((ridge) => ({ ...ridge, path: ridgePath(random, ridge.y, ridge.spread) })),
    }
  }, [seed])

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMin slice"
      className="pointer-events-none absolute inset-0 size-full"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={`oklch(0.2 0.04 ${hue})`} />
          <stop offset="0.42" stopColor={`oklch(0.55 0.09 ${hue})`} />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={`oklch(0.9 0.08 ${hue})`} stopOpacity="0.55" />
          <stop offset="1" stopColor={`oklch(0.9 0.08 ${hue})`} stopOpacity="0" />
        </radialGradient>
        {scene.ridges.map((ridge, i) => (
          // Dół każdego pasma jaśnieje jak mgła w dolinie
          <linearGradient key={ridge.y} id={`${id}-ridge-${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={`oklch(${ridge.lightness} ${ridge.chroma} ${hue})`} />
            <stop
              offset="0.45"
              stopColor={`oklch(${ridge.lightness + 0.05} ${ridge.chroma} ${hue})`}
            />
          </linearGradient>
        ))}
        <linearGradient id={`${id}-scrim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.3" stopColor="var(--color-bg)" stopOpacity="0" />
          <stop offset="0.75" stopColor="var(--color-bg)" stopOpacity="0.8" />
        </linearGradient>
      </defs>

      <rect width={WIDTH} height={HEIGHT} fill={`url(#${id}-sky)`} />
      {scene.stars.map((star, i) => (
        <circle key={i} cx={star.x} cy={star.y} r={star.r} fill="white" opacity="0.5" />
      ))}
      <circle cx={scene.sun.x} cy={scene.sun.y} r={scene.sun.r * 5} fill={`url(#${id}-glow)`} />
      <circle cx={scene.sun.x} cy={scene.sun.y} r={scene.sun.r} fill={`oklch(0.93 0.05 ${hue})`} />
      {scene.ridges.map((ridge, i) => (
        <path key={ridge.y} d={ridge.path} fill={`url(#${id}-ridge-${i})`} />
      ))}
      <rect width={WIDTH} height={HEIGHT} fill={`url(#${id}-scrim)`} />
    </svg>
  )
}
