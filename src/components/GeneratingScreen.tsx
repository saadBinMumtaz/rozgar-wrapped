import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

const STAGES = [
  'Reading your year',
  'Counting the comebacks',
  'Asking your future self',
  'Wrapping it up',
] as const

export default function GeneratingScreen() {
  const [stageIndex, setStageIndex] = useState(0)
  const prefersReducedMotion = Boolean(useReducedMotion())

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStageIndex((prev) => (prev + 1) % STAGES.length)
    }, 900)
    return () => window.clearInterval(interval)
  }, [])

  return (
    <section
      className="generating-cinema"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="generating-top-progress" aria-hidden="true">
        <div
          className={`generating-top-bar ${
            prefersReducedMotion ? 'generating-top-bar-static' : ''
          }`}
        />
      </div>

      <div className="generating-cinema-inner generating-press">
        <span className="mono-label cinema-kicker">
          TYPESETTING YOUR 2026 EDITION
        </span>
        <div className="press-double-rule" aria-hidden="true" />

        <div className="generating-clip-wrap">
          <AnimatePresence mode="wait">
            <motion.h1
              key={STAGES[stageIndex]}
              className="generating-display-title"
              initial={
                prefersReducedMotion
                  ? { y: 0, opacity: 1 }
                  : { y: '105%', opacity: 0 }
              }
              animate={{ y: 0, opacity: 1 }}
              exit={
                prefersReducedMotion
                  ? { y: 0, opacity: 1 }
                  : { y: '-105%', opacity: 0 }
              }
              transition={{
                duration: prefersReducedMotion ? 0 : 0.35,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {STAGES[stageIndex]}
            </motion.h1>
          </AnimatePresence>
        </div>

        <span className="mono-label generating-step-counter">
          0{stageIndex + 1} / 0{STAGES.length}
        </span>
      </div>
    </section>
  )
}
