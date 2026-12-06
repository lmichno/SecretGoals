import {
  create as createConfetti,
  type CreateTypes,
  type Options,
  type Origin,
} from 'canvas-confetti'

export type BurstSize = 'small' | 'medium'

export const CELEBRATION_CANVAS_TEST_ID = 'sg-celebration-canvas'

let confettiCanvas: HTMLCanvasElement | null = null
let confettiInstance: CreateTypes | null = null
let activeBursts = 0
let cachedBaseColors: string[] | null = null
let cachedCompleteColors: string[] | null = null

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function readThemeColors(includeSupport: boolean): string[] {
  if (!includeSupport && cachedBaseColors) return cachedBaseColors
  if (includeSupport && cachedCompleteColors) return cachedCompleteColors

  const style = getComputedStyle(document.documentElement)
  const accent = style.getPropertyValue('--color-accent').trim()
  const accentLight = style.getPropertyValue('--color-accent-light').trim()
  const accentLighter = style.getPropertyValue('--color-accent-lighter').trim()
  const base = [accent, accentLight, accentLighter].filter(Boolean)

  if (base.length === 3) {
    cachedBaseColors = base
  }

  if (!includeSupport) {
    return base
  }

  const support = style.getPropertyValue('--color-support').trim()
  const complete = [...base, support].filter(Boolean)
  if (base.length === 3 && support) {
    cachedCompleteColors = complete
  }
  return complete
}

function getConfettiInstance(): CreateTypes {
  if (confettiInstance && confettiCanvas && document.body.contains(confettiCanvas)) {
    return confettiInstance
  }

  const canvas = document.createElement('canvas')
  canvas.dataset.testid = CELEBRATION_CANVAS_TEST_ID
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.position = 'fixed'
  canvas.style.inset = '0'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.pointerEvents = 'none'
  canvas.style.zIndex = '70'
  document.body.appendChild(canvas)

  confettiCanvas = canvas
  confettiInstance = createConfetti(canvas, {
    resize: true,
    disableForReducedMotion: true,
  })
  return confettiInstance
}

function cleanupCanvas(): void {
  if (activeBursts > 0) return
  confettiInstance?.reset()
  confettiInstance = null
  confettiCanvas?.remove()
  confettiCanvas = null
}

function fire(options: Options): void {
  const instance = getConfettiInstance()
  const result = instance(options)
  if (!result) {
    cleanupCanvas()
    return
  }

  activeBursts += 1
  void result.finally(() => {
    activeBursts = Math.max(0, activeBursts - 1)
    cleanupCanvas()
  })
}

function resolveOrigin(rect: DOMRect | null): Origin {
  if (
    !rect ||
    window.innerWidth <= 0 ||
    window.innerHeight <= 0 ||
    (rect.width === 0 && rect.height === 0 && rect.left === 0 && rect.top === 0)
  ) {
    return { x: 0.5, y: 0.5 }
  }

  const x = Math.min(1, Math.max(0, (rect.left + rect.width / 2) / window.innerWidth))
  const y = Math.min(1, Math.max(0, (rect.top + rect.height / 2) / window.innerHeight))
  return { x, y }
}

export function celebrateBurst(origin: DOMRect | null, size: BurstSize): void {
  if (prefersReducedMotion()) return

  const colors = readThemeColors(false)
  const resolvedOrigin = resolveOrigin(origin)

  if (size === 'small') {
    fire({
      particleCount: 24,
      spread: 55,
      startVelocity: 18,
      gravity: 0.9,
      scalar: 0.6,
      ticks: 90,
      origin: resolvedOrigin,
      colors: colors.length > 0 ? colors : undefined,
    })
    return
  }

  fire({
    particleCount: 70,
    spread: 80,
    startVelocity: 30,
    scalar: 0.8,
    ticks: 140,
    origin: resolvedOrigin,
    colors: colors.length > 0 ? colors : undefined,
  })
}

export function celebrateGoalComplete(): void {
  if (prefersReducedMotion()) return

  const colors = readThemeColors(true)
  const shared: Options = {
    particleCount: 75,
    spread: 70,
    startVelocity: 45,
    ticks: 150,
    colors: colors.length > 0 ? colors : undefined,
  }

  fire({
    ...shared,
    angle: 60,
    origin: { x: 0, y: 0.7 },
  })
  fire({
    ...shared,
    angle: 120,
    origin: { x: 1, y: 0.7 },
  })
}
