import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { WrappedEntry, WrappedNarrative } from '../types/wrapped'
import { pluralLabel } from '../utils/format'

const TOTAL_CARDS = 7

const CARD_THEMES = [
  { bg: 'var(--card-persona)', isDark: false },
  { bg: 'var(--card-numbers)', isDark: false },
  { bg: 'var(--card-ratio)', isDark: false },
  { bg: 'var(--card-peak)', isDark: false },
  { bg: 'var(--card-letter)', isDark: true },
  { bg: 'var(--card-move)', isDark: false },
  { bg: 'var(--card-share)', isDark: false },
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

  const theme = CARD_THEMES[index]
  const maxBar = Math.max(entry.interviews, entry.rejections, 1)
  const interviewsBarPct =
    entry.interviews > 0
      ? Math.max(12, Math.round((entry.interviews / maxBar) * 100))
      : 6
  const rejectionsBarPct =
    entry.rejections > 0
      ? Math.max(12, Math.round((entry.rejections / maxBar) * 100))
      : 6

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/w/${slug}`
      : `/w/${slug}`

  const slideVariants = {
    enter: (dir: number) =>
      prefersReducedMotion
        ? { opacity: 1, x: 0, scale: 1 }
        : { opacity: 0, x: dir > 0 ? 48 : -48, scale: 0.96 },
    center: { opacity: 1, x: 0, scale: 1 },
    exit: (dir: number) =>
      prefersReducedMotion
        ? { opacity: 1, x: 0, scale: 1 }
        : { opacity: 0, x: dir > 0 ? -48 : 48, scale: 0.96 },
  }

  return (
    <div
      className={`deck-overlay ${theme.isDark ? 'deck-theme-dark' : 'deck-theme-light'}`}
      style={{ backgroundColor: theme.bg }}
      role="region"
      aria-label="Rozgar Wrapped 2026 card deck"
    >
      <span
        className={`watermark-2026 ${theme.isDark ? 'watermark-dark' : 'watermark-light'}`}
        aria-hidden="true"
      >
        2026
      </span>
      <div
        className={`halftone-motif ${theme.isDark ? 'halftone-dark' : 'halftone-light'}`}
        aria-hidden="true"
      />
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
                  segIdx <= index ? 'deck-progress-done' : ''
                }`}
              />
            </button>
          ))}
        </div>

        <div className="deck-header-row">
          <span className="deck-brand mono-label">
            {entry.display_name} &bull; 2026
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
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : {
                    type: 'spring',
                    stiffness: 320,
                    damping: 30,
                    mass: 0.85,
                  }
            }
            className="deck-card-body"
          >
            {/* 01: Persona card (lime) */}
            {index === 0 && (
              <div className="story-card story-card-persona">
                <div className="rotating-badge" aria-hidden="true">
                  <svg viewBox="0 0 120 120" width="96" height="96">
                    <defs>
                      <path
                        id="wrappedCirclePath"
                        d="M 60, 60 m -42, 0 a 42,42 0 1,1 84,0 a 42,42 0 1,1 -84,0"
                      />
                    </defs>
                    <text className="rotating-badge-text">
                      <textPath href="#wrappedCirclePath" startOffset="0%">
                        ROZGAR WRAPPED 2026 • ROZGAR WRAPPED 2026 •
                      </textPath>
                    </text>
                  </svg>
                </div>

                <span className="story-kicker mono-label">01 / YOUR PERSONA</span>
                <h1 className="story-persona-title">{narrative.persona}</h1>
                <p className="story-lead story-lead-medium">
                  {narrative.personaLine}
                </p>
                {entry.role && (
                  <span className="story-meta-pill mono-label">
                    {entry.role}
                  </span>
                )}
              </div>
            )}

            {/* 02: Numbers card (coral) */}
            {index === 1 && (
              <div className="story-card">
                <span className="story-kicker mono-label">02 / YOUR NUMBERS</span>
                <div className="stats-grid-bold">
                  <div className="stat-block">
                    <span className="stat-huge">
                      <CountUpNumber
                        target={entry.applications}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="mono-label stat-caption">
                      {pluralLabel(entry.applications, 'APPLICATION', 'APPLICATIONS')}
                    </span>
                  </div>
                  <div className="stat-block">
                    <span className="stat-huge">
                      <CountUpNumber
                        target={entry.interviews}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="mono-label stat-caption">
                      {pluralLabel(entry.interviews, 'INTERVIEW', 'INTERVIEWS')}
                    </span>
                  </div>
                  <div className="stat-block">
                    <span className="stat-huge">
                      <CountUpNumber
                        target={entry.rejections}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="mono-label stat-caption">
                      {pluralLabel(entry.rejections, 'REJECTION', 'REJECTIONS')}
                    </span>
                  </div>
                  <div className="stat-block">
                    <span className="stat-huge">
                      <CountUpNumber
                        target={entry.offers}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="mono-label stat-caption">
                      {pluralLabel(entry.offers, 'OFFER', 'OFFERS')}
                    </span>
                  </div>
                </div>
                <p className="story-lead">{narrative.numbersLine}</p>
                {comparisonLine && (
                  <p className="story-comparison-pill mono-label">
                    {comparisonLine}
                  </p>
                )}
              </div>
            )}

            {/* 03: Ratio card (sky) */}
            {index === 2 && (
              <div className="story-card">
                <span className="story-kicker mono-label">
                  03 / INTERVIEWS VS REJECTIONS
                </span>
                <div className="ratio-bars-stack">
                  <div className="ratio-row">
                    <span className="mono-label ratio-row-label">INTERVIEWS</span>
                    <div className="ratio-track-row">
                      <div
                        className="ratio-bar-thick ratio-bar-ink"
                        style={{ width: `${interviewsBarPct}%` }}
                      />
                      <span className="ratio-count-end">
                        {entry.interviews.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="ratio-row">
                    <span className="mono-label ratio-row-label">REJECTIONS</span>
                    <div className="ratio-track-row">
                      <div
                        className="ratio-bar-thick ratio-bar-paper"
                        style={{ width: `${rejectionsBarPct}%` }}
                      />
                      <span className="ratio-count-end">
                        {entry.rejections.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="story-lead">{narrative.ratioLine}</p>
              </div>
            )}

            {/* 04: Peak card (pink) */}
            {index === 3 && (
              <div className="story-card">
                <span className="story-kicker mono-label">
                  04 / THE TURNING POINTS
                </span>
                <div className="months-stacked">
                  <div className="month-stack-item">
                    <span className="mono-label month-stack-label">HARDEST</span>
                    <h2 className="month-stack-word">
                      {entry.hardest_month || 'Quiet Grind'}
                    </h2>
                  </div>
                  <div className="month-stack-divider" aria-hidden="true" />
                  <div className="month-stack-item">
                    <span className="mono-label month-stack-label">PEAK</span>
                    <h2 className="month-stack-word">
                      {entry.peak_month || 'Breakthrough'}
                    </h2>
                  </div>
                </div>
                <p className="story-lead">{narrative.peakLine}</p>
              </div>
            )}

            {/* 05: Letter card (dark cinematic) */}
            {index === 4 && (
              <div className="story-card story-card-letter">
                <span className="story-kicker mono-label">
                  05 / FROM YOUR FUTURE SELF
                </span>
                <div className="letter-violet-rule" aria-hidden="true" />
                <p className="letter-editorial">{narrative.letter}</p>
                <p className="letter-signature mono-label">
                  — FUTURE {entry.display_name}
                  {entry.dream_role ? ` · ${entry.dream_role}` : ''}
                </p>
              </div>
            )}

            {/* 06: Next move card (amber) */}
            {index === 5 && (
              <div className="story-card">
                <span className="story-kicker mono-label">
                  06 / YOUR 2027 MOVE
                </span>
                <h2 className="story-next-move-hero">{narrative.nextMove}</h2>
                {entry.top_skill && (
                  <span className="story-meta-pill mono-label">
                    ANCHOR SKILL: {entry.top_skill}
                  </span>
                )}
              </div>
            )}

            {/* 07: Share poster card (violet) */}
            {index === 6 && (
              <div className="story-card story-card-share">
                <span className="story-kicker mono-label">
                  07 / SHARE YOUR 2026
                </span>

                <div className="share-poster" ref={shareCardRef}>
                  <div className="share-poster-top mono-label">
                    <span>ROZGAR WRAPPED</span>
                    <span>2026</span>
                  </div>

                  <div className="share-poster-center">
                    <span className="mono-label share-poster-name">
                      {entry.display_name}
                      {entry.role ? ` · ${entry.role}` : ''}
                    </span>
                    <h2 className="share-poster-persona">{narrative.persona}</h2>
                  </div>

                  <div className="share-poster-metrics">
                    <div className="share-poster-metric">
                      <strong>{entry.applications.toLocaleString()}</strong>
                      <span className="mono-label">
                        {pluralLabel(entry.applications, 'APP', 'APPS')}
                      </span>
                    </div>
                    <div className="share-poster-metric">
                      <strong>{entry.interviews.toLocaleString()}</strong>
                      <span className="mono-label">
                        {pluralLabel(entry.interviews, 'INTERVIEW', 'INTERVIEWS')}
                      </span>
                    </div>
                    <div className="share-poster-metric">
                      <strong>{entry.offers.toLocaleString()}</strong>
                      <span className="mono-label">
                        {pluralLabel(entry.offers, 'OFFER', 'OFFERS')}
                      </span>
                    </div>
                  </div>

                  <div className="share-poster-foot mono-label">
                    <span>ROZGAR WRAPPED 2026</span>
                    <span className="share-poster-url">{shareUrl}</span>
                  </div>
                </div>

                <div className="share-poster-actions">
                  <button
                    type="button"
                    className="btn-ink"
                    onClick={() => onDownloadCard?.(shareCardRef.current)}
                    disabled={isDownloading}
                  >
                    {isDownloading ? 'Saving PNG…' : 'Download card'}
                  </button>
                  <button
                    type="button"
                    className="btn-ink"
                    onClick={() => onCopyLink?.()}
                  >
                    Copy link
                  </button>
                </div>

                {onMakeMine && (
                  <button
                    type="button"
                    className="share-make-mine-ink mono-label"
                    onClick={onMakeMine}
                  >
                    MAKE YOUR OWN WRAPPED →
                  </button>
                )}
              </div>
            )}
          </motion.article>
        </AnimatePresence>
      </div>

      {/* Bottom navigation controls */}
      <footer className="deck-footer">
        <button
          type="button"
          className="deck-nav-btn mono-label"
          onClick={goPrev}
          disabled={index === 0}
        >
          ← PREV
        </button>
        <span className="deck-counter mono-label">
          0{index + 1} / 0{TOTAL_CARDS}
        </span>
        <button
          type="button"
          className="deck-nav-btn mono-label"
          onClick={goNext}
          disabled={index === TOTAL_CARDS - 1}
        >
          NEXT →
        </button>
      </footer>
    </div>
  )
}
