import { useEffect, type RefObject } from 'react'

/** Po tylu ms od puszczenia palca rozpęd na pewno wygasł. */
const SETTLE_MS = 1500

/**
 * Jeden gest dotykowy przesuwa feed najwyżej o jeden slajd w każdą stronę. Samo
 * `scroll-snap-stop: always` nie wystarcza: długi i szybki gest mija punkt następnego slajdu jeszcze
 * przed puszczeniem palca, więc przeglądarka zatrzymuje się dopiero na kolejnym.
 *
 * `feedKey` zmienia się razem z elementem listy (filtr) i jest `null`, gdy listy nie ma na ekranie.
 */
export function useSingleSlideSwipe(ref: RefObject<HTMLElement | null>, feedKey: string | null) {
  useEffect(() => {
    const container = ref.current
    if (feedKey === null || !container) return

    let startIndex: number | null = null
    let timer: number | undefined
    let frame = 0

    const release = () => {
      startIndex = null
    }

    const onTouchStart = (event: TouchEvent) => {
      window.clearTimeout(timer)
      // Drugi palec nie zaczyna nowego gestu
      if (event.touches.length > 1 && startIndex !== null) return
      startIndex = Math.round(container.scrollTop / container.clientHeight)
    }

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length > 0) return
      window.clearTimeout(timer)
      timer = window.setTimeout(release, SETTLE_MS)
    }

    const onScroll = () => {
      if (startIndex === null) return
      const min = (startIndex - 1) * container.clientHeight
      const max = (startIndex + 1) * container.clientHeight
      const clamped = Math.min(Math.max(container.scrollTop, min), max)
      // Tolerancja 1 px na zaokrąglenia
      if (Math.abs(clamped - container.scrollTop) <= 1) return
      // Sama zmiana pozycji nie przerywa rozpędu, robi to dopiero wyłączenie przewijania na chwilę
      container.style.overflowY = 'hidden'
      container.scrollTo({ top: clamped, behavior: 'instant' })
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          container.style.overflowY = ''
        })
      })
    }

    const passive = { passive: true }
    container.addEventListener('touchstart', onTouchStart, passive)
    container.addEventListener('touchend', onTouchEnd, passive)
    container.addEventListener('touchcancel', onTouchEnd, passive)
    container.addEventListener('scroll', onScroll, passive)
    // Kółko i klawiatura przewijają bez limitu
    container.addEventListener('wheel', release, passive)
    container.addEventListener('keydown', release)

    return () => {
      window.clearTimeout(timer)
      window.cancelAnimationFrame(frame)
      container.style.overflowY = ''
      container.removeEventListener('touchstart', onTouchStart)
      container.removeEventListener('touchend', onTouchEnd)
      container.removeEventListener('touchcancel', onTouchEnd)
      container.removeEventListener('scroll', onScroll)
      container.removeEventListener('wheel', release)
      container.removeEventListener('keydown', release)
    }
  }, [ref, feedKey])
}
