import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { WrappedEntry, WrappedNarrative } from '../types/wrapped'

const TOTAL_CARDS = 7

const CARD_BG_VARS = [
  'var(--card-bg-1)',
  'var(--card-bg-2)',
  'var(--card-bg-3)',
  'var(--card-bg-4)',
  'var(--card-bg-5)',
  'var(--card-bg-6)',
  'var(--card-bg-7)',
] as const

interface CountUpProps {
  target: number
  reducedMotion: boolean
}

function CountUpNumber({ target, reducedMotion }: CountUpProps) {
  const [value, setValue] = useState(reducedMotion ? target : 0)

  useEffect(() => {
    if (reducedMotion || target <= 0) {
      setValue(target)
      return
    }

    let frameId = 0
    const duration = 700
    const startTime = performance.now()

    const tick = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(1, elapsed / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setValue(Math.round(eased * target))
      if (progress < 1) {
        frameId = requestAnimationFrame(tick)
      }
    }

    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [target, reducedMotion])

  return <>{value.toLocaleString()}</>
}

export interface CardDeckProps {
  entry: WrappedEntry
  narrative: WrappedNarrative
  slug: string
  comparisonLine?: string | null
  onClose: () => void
  onMakeMine?: () => void
  onCopyLink?: () => void
  onDownloadCard?: (cardNode: HTMLElement | null) => void
  isDownloading?: boolean
}

export default function CardDeck({
  entry,
  narrative,
  slug,
  comparisonLine,
  onClose,
  onMakeMine,
  onCopyLink,
  onDownloadCard,
  isDownloading = false,
}: CardDeckProps) {
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const prefersReducedMotion = Boolean(useReducedMotion())
  const touchStartXRef = useRef<number | null>(null)
  const touchStartYRef = useRef<number | null>(null)
  const shareCardRef = useRef<HTMLDivElement | null>(null)

  const goNext = useCallback(() => {
    setDirection(1)
    setIndex((prev) => Math.min(TOTAL_CARDS - 1, prev + 1))
  }, [])

  const goPrev = useCallback(() => {
    setDirection(-1)
    setIndex((prev) => Math.max(0, prev - 1))
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === ' ') {
        event.preventDefault()
        goNext()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goPrev()
      } else if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [goNext, goPrev, onClose])

  const handleStageClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (target.closest('button, a, input, textarea, select')) {
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const clickX = event.clientX - rect.left
    if (clickX < rect.width * 0.35) {
      goPrev()
    } else {
      goNext()
    }
  }

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0]
    touchStartXRef.current = touch.clientX
    touchStartYRef.current = touch.clientY
  }

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) {
      return
    }
    const touch = event.changedTouches[0]
    const dx = touch.clientX - touchStartXRef.current
    const dy = touch.clientY - touchStartYRef.current
    touchStartXRef.current = null
    touchStartYRef.current = null

    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        goNext()
      } else {
        goPrev()
      }
    }
  }

  const totalRatio = entry.interviews + entry.rejections
  const interviewsPct =
    totalRatio > 0 ? Math.round((entry.interviews / totalRatio) * 100) : 50
  const rejectionsPct = totalRatio > 0 ? 100 - interviewsPct : 50

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/w/${slug}`
      : `/w/${slug}`

  const slideVariants = {
    enter: (dir: number) =>
      prefersReducedMotion
        ? { opacity: 1, x: 0 }
        : { opacity: 0, x: dir > 0 ? 36 : -36 },
    center: { opacity: 1, x: 0 },
    exit: (dir: number) =>
      prefersReducedMotion
        ? { opacity: 1, x: 0 }
        : { opacity: 0, x: dir > 0 ? -36 : 36 },
  }

  return (
    <div
      className="deck-overlay"
      style={{ backgroundColor: CARD_BG_VARS[index] }}
      role="region"
      aria-label="Rozgar Wrapped 2026 card deck"
    >
      {/* Top stories progress bar + header */}
      <header className="deck-topbar">
        <div
          className="deck-progress"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={TOTAL_CARDS}
          aria-valuenow={index + 1}
          aria-label={`Card ${index + 1} of ${TOTAL_CARDS}`}
        >
          {Array.from({ length: TOTAL_CARDS }).map((_, segIdx) => (
            <button
              key={segIdx}
              type="button"
              className="deck-progress-btn"
              onClick={() => {
                setDirection(segIdx >= index ? 1 : -1)
                setIndex(segIdx)
              }}
              aria-label={`Go to card ${segIdx + 1}`}
            >
              <span
                className={`deck-progress-fill ${
                  segIdx < index
                    ? 'deck-progress-done'
                    : segIdx === index
                      ? 'deck-progress-active'
                      : ''
                }`}
              />
            </button>
          ))}
        </div>

        <div className="deck-header-row">
          <span className="deck-brand">
            {entry.display_name}&rsquo;s 2026 Wrapped
          </span>
          <button
            type="button"
            className="deck-close-btn"
            onClick={onClose}
            aria-label="Close card deck"
          >
            ✕
          </button>
        </div>
      </header>

      {/* Main interactive stage */}
      <div
        className="deck-stage"
        onClick={handleStageClick}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <AnimatePresence mode="wait" custom={direction}>
          <motion.article
            key={index}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: 'easeOut' }}
            className="deck-card-body"
          >
            {index === 0 && (
              <div className="story-card story-card-center">
                <span className="story-kicker">Your 2026 Job Hunt Persona</span>
                <h1 className="story-persona-title">{narrative.persona}</h1>
                <p className="story-lead">{narrative.personaLine}</p>
                {entry.role && (
                  <span className="story-meta-pill">{entry.role}</span>
                )}
              </div>
            )}

            {index === 1 && (
              <div className="story-card story-card-center">
                <span className="story-kicker">Your Year in Numbers</span>
                <div className="stats-grid">
                  <div className="stat-tile">
                    <span className="stat-value">
                      <CountUpNumber
                        target={entry.applications}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="stat-label">Applications</span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-value">
                      <CountUpNumber
                        target={entry.interviews}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="stat-label">Interviews</span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-value">
                      <CountUpNumber
                        target={entry.rejections}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="stat-label">Rejections</span>
                  </div>
                  <div className="stat-tile">
                    <span className="stat-value stat-value-accent">
                      <CountUpNumber
                        target={entry.offers}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="stat-label">Offers</span>
                  </div>
                </div>
                <p className="story-lead">{narrative.numbersLine}</p>
                {comparisonLine && (
                  <p className="story-comparison">{comparisonLine}</p>
                )}
              </div>
            )}

            {index === 2 && (
              <div className="story-card story-card-center">
                <span className="story-kicker">Signal Through the Noise</span>
                <h2 className="story-heading">Interviews vs. Rejections</h2>
                <div className="ratio-block">
                  <div className="ratio-labels">
                    <span className="ratio-tag ratio-tag-interviews">
                      Interviews: {entry.interviews}
                    </span>
                    <span className="ratio-tag ratio-tag-rejections">
                      Rejections: {entry.rejections}
                    </span>
                  </div>
                  <div
                    className="ratio-bar"
                    role="img"
                    aria-label={`${entry.interviews} interviews compared to ${entry.rejections} rejections`}
                  >
                    <div
                      className="ratio-fill-interviews"
                      style={{ width: `${Math.max(interviewsPct, entry.interviews > 0 ? 8 : 0)}%` }}
                    />
                    <div
                      className="ratio-fill-rejections"
                      style={{ width: `${Math.max(rejectionsPct, entry.rejections > 0 ? 8 : 0)}%` }}
                    />
                  </div>
                </div>
                <p className="story-lead">{narrative.ratioLine}</p>
              </div>
            )}

            {index === 3 && (
              <div className="story-card story-card-center">
                <span className="story-kicker">The Turning Points</span>
                <div className="months-pair">
                  <div className="month-box month-box-peak">
                    <span className="month-label">Peak Month</span>
                    <span className="month-value">
                      {entry.peak_month || 'Your Brightest Stretch'}
                    </span>
                  </div>
                  <div className="month-box month-box-hardest">
                    <span className="month-label">Hardest Month</span>
                    <span className="month-value">
                      {entry.hardest_month || 'The Quiet Grind'}
                    </span>
                  </div>
                </div>
                <p className="story-lead">{narrative.peakLine}</p>
              </div>
            )}

            {index === 4 && (
              <div className="story-card">
                <span className="story-kicker">A Letter From Future You</span>
                <div className="letter-paper">
                  <p className="letter-body">{narrative.letter}</p>
                  <p className="letter-signoff">
                    — Future {entry.display_name}
                    {entry.dream_role ? `, ${entry.dream_role}` : ''}
                  </p>
                </div>
              </div>
            )}

            {index === 5 && (
              <div className="story-card story-card-center">
                <span className="story-kicker">Your 2027 move</span>
                <h2 className="story-next-move">{narrative.nextMove}</h2>
                {entry.top_skill && (
                  <span className="story-meta-pill">
                    Anchor skill: {entry.top_skill}
                  </span>
                )}
              </div>
            )}

            {index === 6 && (
              <div className="story-card story-card-center">
                <div className="share-export-card" ref={shareCardRef}>
                  <span className="share-export-brand">
                    Rozgar Wrapped 2026
                  </span>
                  <h2 className="share-export-persona">{narrative.persona}</h2>
                  <p className="share-export-name">
                    {entry.display_name}
                    {entry.role ? ` · ${entry.role}` : ''}
                  </p>
                  <div className="share-export-stats">
                    <div>
                      <strong>{entry.applications}</strong>
                      <span>Apps</span>
                    </div>
                    <div>
                      <strong>{entry.interviews}</strong>
                      <span>Interviews</span>
                    </div>
                    <div>
                      <strong>{entry.offers}</strong>
                      <span>Offers</span>
                    </div>
                  </div>
                  <p className="share-export-url">{shareUrl}</p>
                </div>

                <div className="share-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onDownloadCard?.(shareCardRef.current)}
                    disabled={isDownloading}
                  >
                    {isDownloading ? 'Saving PNG…' : 'Download card'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => onCopyLink?.()}
                  >
                    Copy link
                  </button>
                  {onMakeMine && (
                    <button
                      type="button"
                      className="btn-link share-make-mine"
                      onClick={onMakeMine}
                    >
                      Make your own Wrapped →
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.article>
        </AnimatePresence>
      </div>

      {/* Bottom navigation controls */}
      <footer className="deck-footer">
        <button
          type="button"
          className="deck-nav-btn"
          onClick={goPrev}
          disabled={index === 0}
        >
          ← Prev
        </button>
        <span className="deck-counter">
          {index + 1} / {TOTAL_CARDS}
        </span>
        <button
          type="button"
          className="deck-nav-btn"
          onClick={goNext}
          disabled={index === TOTAL_CARDS - 1}
        >
          Next →
        </button>
      </footer>
    </div>
  )
}
