import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type {
  WrappedEntry,
  WrappedNarrative,
  WrappedStats,
} from '../types/wrapped'
import { pluralLabel } from '../utils/format'
import {
  playButtonClick,
  playCardBack,
  playCardNext,
  playCarriageBell,
  playShareCelebration,
  playTypingTick,
  unlockAudio,
} from '../utils/sound'

const TOTAL_CARDS = 7

const SHORT_MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const

function matchMonthCode(monthName: string | null): string | null {
  if (!monthName) return null
  const code = monthName.trim().slice(0, 3).toUpperCase()
  return SHORT_MONTHS.includes(code as (typeof SHORT_MONTHS)[number])
    ? code
    : null
}

const CARD_THEMES = [
  { accent: 'var(--card-persona)', label: 'VERMILION', durationMs: 6000 },
  { accent: 'var(--card-numbers)', label: 'INK', durationMs: 6000 },
  { accent: 'var(--card-ratio)', label: 'TEAL', durationMs: 6000 },
  { accent: 'var(--card-peak)', label: 'OCHRE', durationMs: 6000 },
  { accent: 'var(--card-letter)', label: 'LETTER', durationMs: 6000 },
  { accent: 'var(--card-move)', label: 'GREEN', durationMs: 6000 },
  { accent: 'var(--card-share)', label: 'POSTER', durationMs: 0 },
] as const

const CONFETTI_COLORS = [
  '#D93A1E',
  '#141310',
  '#0E5A5A',
  '#B97A0F',
  '#1E5B34',
  '#EAE3D5',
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

interface ConfettiBurstProps {
  burstKey: number
  reducedMotion: boolean
}

function ConfettiBurst({ burstKey, reducedMotion }: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (burstKey === 0 || reducedMotion) {
      setVisible(false)
      return
    }
    setVisible(true)
  }, [burstKey, reducedMotion])

  useEffect(() => {
    if (!visible || burstKey === 0 || reducedMotion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.scale(dpr, dpr)

    const particles = Array.from({ length: 140 }, (_, i) => {
      const originX =
        i % 3 === 0
          ? width * 0.22
          : i % 3 === 1
            ? width * 0.78
            : width * 0.5
      const originY = height * 0.28 + (Math.random() - 0.5) * 60
      const angle = Math.random() * Math.PI * 2
      const speed = 3.5 + Math.random() * 9.5
      return {
        x: originX + (Math.random() - 0.5) * 40,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 5.5,
        w: 8 + Math.random() * 7,
        h: 5 + Math.random() * 5,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        color:
          CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      }
    })

    const durationMs = 2600
    const startTime = performance.now()
    let rafId = 0

    const render = (now: number) => {
      const elapsed = now - startTime
      const t = Math.min(1, elapsed / durationMs)
      ctx.clearRect(0, 0, width, height)

      const alpha = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28)

      for (const p of particles) {
        p.x += p.vx
        p.y += p.vy
        p.vy += 0.18
        p.vx *= 0.992
        p.rotation += p.vRot

        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rotation)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        ctx.restore()
      }

      if (t < 1) {
        rafId = requestAnimationFrame(render)
      } else {
        ctx.clearRect(0, 0, width, height)
        setVisible(false)
      }
    }

    rafId = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(rafId)
      ctx.clearRect(0, 0, width, height)
    }
  }, [visible, burstKey, reducedMotion])

  if (!visible || reducedMotion) return null

  return (
    <canvas
      ref={canvasRef}
      className="confetti-canvas"
      aria-hidden="true"
    />
  )
}

export interface CardDeckProps {
  entry: WrappedEntry
  narrative: WrappedNarrative
  slug: string
  stats?: WrappedStats | null
  comparisonLine?: string | null
  muted: boolean
  onToggleMute: () => void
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
  stats,
  comparisonLine,
  muted,
  onToggleMute,
  onClose,
  onMakeMine,
  onCopyLink,
  onDownloadCard,
  isDownloading = false,
}: CardDeckProps) {
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const [progress, setProgress] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [revealedChars, setRevealedChars] = useState(0)
  const [confettiKey, setConfettiKey] = useState(0)
  const [showPauseHint, setShowPauseHint] = useState(true)

  // Lock background page scroll while deck is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [])

  // Fade out first-card-only hint after 3 seconds
  useEffect(() => {
    if (index !== 0) {
      setShowPauseHint(false)
      return
    }
    const timer = window.setTimeout(() => {
      setShowPauseHint(false)
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [index])

  const prefersReducedMotion = Boolean(useReducedMotion())
  const touchStartXRef = useRef<number | null>(null)
  const touchStartYRef = useRef<number | null>(null)
  const pointerDownTimeRef = useRef<number>(0)
  const longPressTriggeredRef = useRef(false)
  const shareCardRef = useRef<HTMLDivElement | null>(null)

  const goNext = useCallback((isManual = false) => {
    if (isManual) {
      unlockAudio()
    }
    setIndex((prev) => {
      if (prev >= TOTAL_CARDS - 1) return prev
      setDirection(1)
      setProgress(0)
      if (prev + 1 < TOTAL_CARDS - 1) {
        playCardNext()
      }
      return prev + 1
    })
  }, [])

  const goPrev = useCallback((isManual = false) => {
    if (isManual) {
      unlockAudio()
    }
    setIndex((prev) => {
      if (prev <= 0) return prev
      setDirection(-1)
      setProgress(0)
      playCardBack()
      return prev - 1
    })
  }, [])

  // Trigger confetti + celebration sparkle every time Share card (index 6) becomes active
  useEffect(() => {
    if (index === TOTAL_CARDS - 1) {
      setConfettiKey((prev) => prev + 1)
      playShareCelebration()
    }
  }, [index])

  const letterDone =
    index !== 4 || revealedChars >= narrative.letter.length

  // True Stories auto-advance timer with smooth fill + pause/resume.
  // On Letter card (index 4), reading timer starts only after typing completes (6s reading time).
  useEffect(() => {
    const duration = CARD_THEMES[index].durationMs
    if (prefersReducedMotion || duration <= 0 || index === TOTAL_CARDS - 1) {
      setProgress(1)
      return
    }
    if (index === 4 && !letterDone) {
      setProgress(0)
      return
    }

    let rafId = 0
    let lastTime = performance.now()

    const step = (now: number) => {
      const dt = now - lastTime
      lastTime = now

      if (!isPaused) {
        setProgress((prev) => {
          const next = prev + dt / duration
          if (next >= 1) {
            return 1
          }
          return next
        })
      }
      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [index, isPaused, prefersReducedMotion, letterDone])

  // Advance when progress reaches 1 on auto-advancing cards
  useEffect(() => {
    const duration = CARD_THEMES[index].durationMs
    if (
      !prefersReducedMotion &&
      duration > 0 &&
      index < TOTAL_CARDS - 1 &&
      progress >= 1
    ) {
      goNext()
    }
  }, [progress, index, prefersReducedMotion, goNext])

  // Calm character-by-character typewriter reveal on Letter card (index 4)
  useEffect(() => {
    if (index !== 4) return
    if (prefersReducedMotion) {
      setRevealedChars(narrative.letter.length)
      return
    }
    setRevealedChars(0)
    const timer = window.setInterval(() => {
      setRevealedChars((prev) => {
        if (prev >= narrative.letter.length) {
          window.clearInterval(timer)
          return prev
        }
        const next = prev + 1
        if (next >= narrative.letter.length) {
          playCarriageBell()
        } else if (next % 4 === 0 && narrative.letter[next - 1] !== ' ') {
          playTypingTick()
        }
        return next
      })
    }, 24)
    return () => window.clearInterval(timer)
  }, [index, narrative.letter, prefersReducedMotion])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === ' ') {
        event.preventDefault()
        goNext(true)
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goPrev(true)
      } else if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [goNext, goPrev, onClose])

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (target.closest('button, a, input, textarea, select')) {
      return
    }
    pointerDownTimeRef.current = performance.now()
    longPressTriggeredRef.current = false
    setIsPaused(true)
  }

  const handlePointerUp = () => {
    if (pointerDownTimeRef.current > 0) {
      const heldMs = performance.now() - pointerDownTimeRef.current
      if (heldMs > 220) {
        longPressTriggeredRef.current = true
      }
      pointerDownTimeRef.current = 0
    }
    setIsPaused(false)
  }

  const handleStageClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (target.closest('button, a, input, textarea, select')) {
      return
    }
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false
      return
    }
    // Tap on Letter card finishes typewriter immediately if still typing
    if (index === 4 && revealedChars < narrative.letter.length) {
      setRevealedChars(narrative.letter.length)
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const clickX = event.clientX - rect.left
    if (clickX < rect.width * 0.35) {
      goPrev(true)
    } else {
      goNext(true)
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
        goNext(true)
      } else {
        goPrev(true)
      }
    }
  }

  const theme = CARD_THEMES[index]
  const maxBar = Math.max(entry.interviews, entry.rejections, 1)
  const interviewsBarPct =
    entry.interviews > 0
      ? Math.max(14, Math.round((entry.interviews / maxBar) * 100))
      : 6
  const rejectionsBarPct =
    entry.rejections > 0
      ? Math.max(14, Math.round((entry.rejections / maxBar) * 100))
      : 6

  const showRatioStatsComparison = Boolean(stats && stats.total >= 5)
  const hardestCode = matchMonthCode(entry.hardest_month)
  const peakCode = matchMonthCode(entry.peak_month)

  const nextMoveChips = [
    entry.dream_role ? { label: 'TARGET', value: entry.dream_role } : null,
    entry.top_skill ? { label: 'WEAPON', value: entry.top_skill } : null,
    entry.peak_month ? { label: 'MOMENTUM', value: entry.peak_month } : null,
  ].filter((chip): chip is { label: string; value: string } => chip !== null)

  // Crisp slide + scale without muddy mid-transition translucency on colour blocks
  const slideVariants = {
    enter: (dir: number) =>
      prefersReducedMotion
        ? { opacity: 1, x: 0, scale: 1 }
        : { opacity: 1, x: dir > 0 ? 56 : -56, scale: 0.97 },
    center: { opacity: 1, x: 0, scale: 1 },
    exit: (dir: number) =>
      prefersReducedMotion
        ? { opacity: 1, x: 0, scale: 1 }
        : { opacity: 1, x: dir > 0 ? -56 : 56, scale: 0.97 },
  }

  return (
    <div
      className="deck-overlay deck-newsprint"
      role="region"
      aria-label="Rozgar Wrapped 2026 card deck"
      data-slug={slug}
    >
      <ConfettiBurst
        burstKey={confettiKey}
        reducedMotion={prefersReducedMotion}
      />

      {/* Header zone: stories progress bars + masthead controls */}
      <header className="deck-topbar">
        <div
          className="deck-progress"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={TOTAL_CARDS}
          aria-valuenow={index + 1}
          aria-label={`Card ${index + 1} of ${TOTAL_CARDS}`}
        >
          {Array.from({ length: TOTAL_CARDS }).map((_, segIdx) => {
            const fillPct =
              segIdx < index
                ? 100
                : segIdx === index
                  ? Math.round(progress * 100)
                  : 0
            return (
              <button
                key={segIdx}
                type="button"
                className="deck-progress-btn"
                onClick={() => {
                  setDirection(segIdx >= index ? 1 : -1)
                  setProgress(0)
                  setIndex(segIdx)
                }}
                aria-label={`Go to card ${segIdx + 1}`}
              >
                <span className="deck-progress-track">
                  <span
                    className="deck-progress-fill-inner"
                    style={{ width: `${fillPct}%` }}
                  />
                </span>
              </button>
            )
          })}
        </div>

        <div className="deck-header-row">
          <span className="deck-brand mono-label">
            ROZGAR WRAPPED &bull; {entry.display_name} &bull; 2026
            {isPaused ? ' · PAUSED' : ''}
          </span>
          <div className="deck-header-controls">
            <button
              type="button"
              className="deck-square-btn sound-toggle-btn"
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className="deck-square-btn"
              onClick={onClose}
              aria-label="Close card deck"
            >
              ✕
            </button>
          </div>
        </div>
      </header>

      {/* Middle statement zone: framed print poster */}
      <div
        className="deck-stage"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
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
                    stiffness: 340,
                    damping: 32,
                    mass: 0.85,
                  }
            }
            className="deck-card-body poster-frame"
            style={{ borderTopColor: theme.accent }}
          >
            {/* 01: Persona card (lime) */}
            {index === 0 && (
              <div className="story-card story-card-persona">
                <div className="rotating-badge rotating-badge-lg" aria-hidden="true">
                  <svg viewBox="0 0 140 140" width="136" height="136">
                    <defs>
                      <path
                        id="wrappedCirclePath"
                        d="M 70, 70 m -50, 0 a 50,50 0 1,1 100,0 a 50,50 0 1,1 -100,0"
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
                {narrative.urduLine && narrative.urduLine.trim().length > 0 && (
                  <p className="story-urdu-line" dir="rtl" lang="ur">
                    {narrative.urduLine}
                  </p>
                )}
                {entry.role && (
                  <span className="story-meta-pill mono-label">
                    {entry.role}
                  </span>
                )}
              </div>
            )}

            {/* 02: Numbers card (coral) */}
            {index === 1 && (
              <div className="story-card story-card-numbers">
                <span className="story-kicker mono-label">02 / YOUR NUMBERS</span>
                <div className="stats-grid-bold stats-grid-expanded">
                  <div className="stat-block">
                    <span className="stat-huge">
                      <CountUpNumber
                        target={entry.applications}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="mono-label stat-caption">
                      {pluralLabel(
                        entry.applications,
                        'APPLICATION',
                        'APPLICATIONS',
                      )}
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
                      {pluralLabel(
                        entry.interviews,
                        'INTERVIEW',
                        'INTERVIEWS',
                      )}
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
                      {pluralLabel(
                        entry.rejections,
                        'REJECTION',
                        'REJECTIONS',
                      )}
                    </span>
                  </div>
                  <div className="stat-block stat-block-offer">
                    <span className="stat-huge">
                      <CountUpNumber
                        target={entry.offers}
                        reducedMotion={prefersReducedMotion}
                      />
                    </span>
                    <span className="mono-label stat-caption">
                      {pluralLabel(entry.offers, 'OFFER', 'OFFERS')}
                    </span>
                    {entry.offers >= 1 && (
                      <span className="offer-yes-pill mono-label">
                        THE YES THAT MATTERED
                      </span>
                    )}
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
                <h2 className="ratio-headline-bebas">{narrative.ratioLine}</h2>
                <div className="ratio-bars-stack">
                  <div className="ratio-row">
                    <span className="mono-label ratio-row-label">
                      {pluralLabel(
                        entry.interviews,
                        'INTERVIEW',
                        'INTERVIEWS',
                      )}
                    </span>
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
                    <span className="mono-label ratio-row-label">
                      {pluralLabel(
                        entry.rejections,
                        'REJECTION',
                        'REJECTIONS',
                      )}
                    </span>
                    <div className="ratio-track-row">
                      <div
                        className="ratio-bar-thick ratio-bar-paper-outlined"
                        style={{ width: `${rejectionsBarPct}%` }}
                      />
                      <span className="ratio-count-end">
                        {entry.rejections.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                {showRatioStatsComparison && stats && (
                  <div className="ratio-avg-compare">
                    <span className="mono-label">YOU VS AVERAGE HERE</span>
                    <div className="ratio-avg-row mono-label">
                      <span>
                        APPS: {entry.applications} VS {stats.avgApplications} AVG
                      </span>
                      <span>
                        INTERVIEWS: {entry.interviews} VS {stats.avgInterviews}{' '}
                        AVG
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 04: Peak card (pink) */}
            {index === 3 && (
              <div className="story-card story-card-peak">
                <span className="story-kicker mono-label">
                  04 / THE TURNING POINTS
                </span>
                <div className="months-stacked">
                  <div className="month-stack-item month-item-hardest">
                    <span className="mono-label month-stack-label">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3 4L13 14M13 14H6M13 14V7"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      HARDEST
                    </span>
                    <h2 className="month-stack-word month-word-hardest">
                      {entry.hardest_month || 'Quiet Grind'}
                    </h2>
                  </div>

                  <div
                    className="month-strip-12"
                    aria-label="Twelve month timeline"
                  >
                    {SHORT_MONTHS.map((m) => {
                      const isHardest = hardestCode === m
                      const isPeak = peakCode === m
                      return (
                        <span
                          key={m}
                          className={`month-strip-cell mono-label ${
                            isPeak
                              ? 'month-strip-peak'
                              : isHardest
                                ? 'month-strip-hardest'
                                : ''
                          }`}
                        >
                          {m}
                          {isHardest && !isPeak && (
                            <span className="month-strip-mark" aria-hidden="true">
                              ↓
                            </span>
                          )}
                          {isPeak && (
                            <span className="month-strip-mark" aria-hidden="true">
                              ↑
                            </span>
                          )}
                        </span>
                      )
                    })}
                  </div>

                  <div className="month-stack-item month-item-peak">
                    <span className="mono-label month-stack-label">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3 13L13 3M13 3H6M13 3V10"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      PEAK
                    </span>
                    <div className="month-peak-bar-wrap">
                      <span className="month-peak-lime-bar" aria-hidden="true" />
                      <h2 className="month-stack-word">
                        {entry.peak_month || 'Breakthrough'}
                      </h2>
                    </div>
                  </div>
                </div>
                <p className="peak-headline">{narrative.peakLine}</p>
              </div>
            )}

            {/* 05: Letter card (typed letter on paper) */}
            {index === 4 && (
              <div className="story-card story-card-letter">
                <div className="letter-masthead">
                  <span className="story-kicker mono-label">
                    05 / FROM YOUR FUTURE SELF
                  </span>
                  <span className="mono-label letter-dateline">
                    DECEMBER 2026
                  </span>
                </div>
                <p className="letter-editorial">
                  {narrative.letter.slice(0, revealedChars)}
                  {!letterDone && (
                    <span className="typewriter-cursor" aria-hidden="true" />
                  )}
                </p>
                <p
                  className={`letter-signature mono-label ${
                    letterDone
                      ? 'letter-signature-visible'
                      : 'letter-signature-hidden'
                  }`}
                >
                  — FUTURE {entry.display_name}
                  {entry.dream_role ? ` · ${entry.dream_role}` : ''}
                </p>
              </div>
            )}

            {/* 06: Next move card (amber) */}
            {index === 5 && (
              <div className="story-card story-card-move">
                <span className="story-kicker mono-label">
                  06 / YOUR 2027 MOVE
                </span>
                <h2 className="story-next-move-hero">{narrative.nextMove}</h2>
                {nextMoveChips.length > 0 && (
                  <div className="next-move-chips">
                    {nextMoveChips.map((chip) => (
                      <div className="next-move-chip" key={chip.label}>
                        <span className="mono-label next-move-chip-label">
                          {chip.label}
                        </span>
                        <span className="next-move-chip-val">{chip.value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 07: Share poster card (violet page, ink poster) */}
            {index === 6 && (
              <div className="story-card story-card-share">
                <span className="story-kicker mono-label">
                  07 / SHARE YOUR 2026
                </span>

                <div className="share-poster share-poster-ink" ref={shareCardRef}>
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
                        {pluralLabel(
                          entry.interviews,
                          'INTERVIEW',
                          'INTERVIEWS',
                        )}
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
                  </div>
                </div>

                {onMakeMine && (
                  <button
                    type="button"
                    className="btn-print btn-print-vermilion share-make-mine-prominent"
                    onClick={() => {
                      playButtonClick()
                      onMakeMine()
                    }}
                  >
                    Make your own
                  </button>
                )}

                <div className="share-poster-actions">
                  <button
                    type="button"
                    className="btn-print btn-print-ink btn-share-action"
                    onClick={() => {
                      playButtonClick()
                      onDownloadCard?.(shareCardRef.current)
                    }}
                    disabled={isDownloading}
                  >
                    {isDownloading ? 'Saving PNG…' : 'Download card'}
                  </button>
                  <button
                    type="button"
                    className="btn-print btn-print-ink btn-share-action"
                    onClick={() => {
                      playButtonClick()
                      onCopyLink?.()
                    }}
                  >
                    Copy link
                  </button>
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
          className="deck-nav-btn mono-label"
          onClick={() => goPrev(true)}
          disabled={index === 0}
        >
          ← PREV
        </button>
        <div className="deck-footer-center">
          {index === 0 && (
            <span
              className={`deck-pause-hint mono-label ${
                showPauseHint ? 'deck-pause-hint-visible' : 'deck-pause-hint-hidden'
              }`}
              aria-hidden={!showPauseHint}
            >
              TAP OR HOLD TO PAUSE
            </span>
          )}
          <span className="deck-counter mono-label">
            0{index + 1} / 0{TOTAL_CARDS}
          </span>
        </div>
        <button
          type="button"
          className="deck-nav-btn mono-label"
          onClick={() => goNext(true)}
          disabled={index === TOTAL_CARDS - 1}
        >
          NEXT →
        </button>
      </footer>
    </div>
  )
}
