import { MotionGlobalConfig, useReducedMotion, type Transition } from 'motion/react'

export const DURATION = { fast: 0.15, base: 0.22, slow: 0.35 } as const

export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]
export const EASE_IN: [number, number, number, number] = [0.4, 0, 1, 1]

export const SPRING: Transition = { type: 'spring', bounce: 0.15, duration: 0.4 }

export function enter(d: keyof typeof DURATION = 'base'): Transition {
  return { duration: DURATION[d], ease: EASE_OUT }
}

export function exit(d: keyof typeof DURATION = 'base'): Transition {
  return { duration: DURATION[d] * 0.7, ease: EASE_IN }
}

export const BACKFILL_HOLD_MS = 600

let reducedMotionInitialized = false

export function initReducedMotion(): void {
  if (reducedMotionInitialized || typeof window === 'undefined') return
  reducedMotionInitialized = true
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  const apply = () => {
    MotionGlobalConfig.skipAnimations = query.matches
  }
  apply()
  query.addEventListener('change', apply)
}

export function usePrefersReducedMotion(): boolean {
  return useReducedMotion() ?? false
}

export function isDesktopModalViewport(): boolean {
  if (typeof window === 'undefined') return true
  return window.matchMedia('(min-width: 640px)').matches
}
