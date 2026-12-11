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
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStageIndex((prev) => (prev + 1) % STAGES.length)
    }, 900)
    return () => window.clearInterval(interval)
  }, [])

  return (
    <section className="generating-shell" aria-live="polite" aria-busy="true">
      <div className="generating-card">
        <div className="generating-spinner" aria-hidden="true" />
        <span className="route-eyebrow">Rozgar Wrapped 2026</span>

        <div className="generating-stage-wrap">
          <AnimatePresence mode="wait">
            <motion.h1
              key={STAGES[stageIndex]}
              className="generating-title"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              {STAGES[stageIndex]}
            </motion.h1>
          </AnimatePresence>
        </div>

        <div className="generating-dots" aria-hidden="true">
          {STAGES.map((stage, idx) => (
            <span
              key={stage}
              className={`generating-dot ${idx === stageIndex ? 'generating-dot-active' : ''}`}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
