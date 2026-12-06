import { useState } from 'react'
import { motion } from 'motion/react'
import { DURATION, EASE_OUT } from '../../lib/motion'
import { cn } from './cn'

interface AnimatedNumberProps {
  value: string
  className?: string
}

/** Liczba statystyki lub odznaki z krótkim „podskokiem” przy zmianie wartości. */
export function AnimatedNumber({ value, className }: AnimatedNumberProps) {
  const [prevValue, setPrevValue] = useState(value)
  const [shouldAnimate, setShouldAnimate] = useState(false)

  if (value !== prevValue) {
    setPrevValue(value)
    setShouldAnimate(true)
  }

  return (
    <motion.span
      key={value}
      initial={shouldAnimate ? { scale: 1 } : false}
      animate={shouldAnimate ? { scale: [1, 1.12, 1] } : { scale: 1 }}
      transition={{ duration: DURATION.slow, ease: EASE_OUT }}
      className={cn('inline-block', className)}
    >
      {value}
    </motion.span>
  )
}
