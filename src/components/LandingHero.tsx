import { useCallback, useEffect, useRef, useState } from 'react'
import type { GalleryItem, WrappedStats } from '../types/wrapped'
import { pluralLabel } from '../utils/format'
import {
  playButtonClick,
  playOpeningSequence,
  playPaperFoldRustle,
  startPressAmbience,
  stopPressAmbience,
  unlockAudio,
} from '../utils/sound'

const TALLY_STORAGE_KEY = 'rozgar_times_daily_tally'
const TALLY_CAP = 99
const OPENED_STORAGE_KEY = 'rozgar_times_paper_opened'

function readStoredTally(): number {
  try {
    const raw = window.localStorage.getItem(TALLY_STORAGE_KEY)
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed >= 0
      ? Math.min(TALLY_CAP, Math.trunc(parsed))
      : 0
  } catch {
    return 0
  }
}

function readHasOpenedBefore(): boolean {
  try {
    return window.localStorage.getItem(OPENED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim()
  if (!trimmed) return 'Correspondent'
  return trimmed.split(/\s+/)[0]
}

interface LandingHeroProps {
  stats: WrappedStats | null
  statsStatus?: 'loading' | 'ready' | 'error'
  gallery: GalleryItem[]
  galleryStatus?: 'loading' | 'ready' | 'error'
  onRetryArchive?: () => void
  muted: boolean
  onToggleMute: () => void
  onStartCreate: () => void
  onOpenSample: () => void
  onOpenWrapped: (slug: string) => void
}

const UNDERLINE_D =
  'M210 28 C330 20, 445 35, 560 24 C625 19, 665 26, 690 21'

export default function LandingHero({
  stats,
  statsStatus = 'ready',
  gallery,
  galleryStatus = 'ready',
  onRetryArchive,
  muted,
  onToggleMute,
  onStartCreate,
  onOpenSample,
  onOpenWrapped,
}: LandingHeroProps) {
  const strokeRef = useRef<SVGPathElement | null>(null)
  const dropRef = useRef<SVGCircleElement | null>(null)
  const penRef = useRef<SVGGElement | null>(null)
  const penBodyRef = useRef<SVGGElement | null>(null)
  const penShadeRef = useRef<SVGPathElement | null>(null)
  const leftColRef = useRef<HTMLElement | null>(null)
  const rightColRef = useRef<HTMLElement | null>(null)
  const audioTimersRef = useRef<number[]>([])

  const [tally, setTally] = useState<number>(() => readStoredTally())
  const [paperState, setPaperState] = useState<
    'folded' | 'unfolding' | 'settled'
  >(() => (readHasOpenedBefore() ? 'settled' : 'folded'))
  const [underlineRun, setUnderlineRun] = useState<number>(() =>
    readHasOpenedBefore() ? 1 : 0,
  )
  const [leftIn, setLeftIn] = useState(() => readHasOpenedBefore())
  const [rightIn, setRightIn] = useState(() => readHasOpenedBefore())

  const clearAudioTimers = useCallback(() => {
    for (const id of audioTimersRef.current) {
      window.clearTimeout(id)
    }
    audioTimersRef.current = []
  }, [])

  const handleOpenPaper = useCallback(() => {
    if (paperState !== 'folded') return
    window.scrollTo({ top: 0, behavior: 'auto' })
    try {
      window.localStorage.setItem(OPENED_STORAGE_KEY, '1')
    } catch {
      // ignore storage errors
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    clearAudioTimers()
    // Create & await AudioContext.resume() inside click gesture, scheduling future-timed foley + music
    void playOpeningSequence(!reduced)

    if (reduced) {
      setPaperState('settled')
      setLeftIn(true)
      setRightIn(true)
      setUnderlineRun((n) => n + 1)
      return
    }

    setPaperState('unfolding')

    audioTimersRef.current.push(
      window.setTimeout(() => {
        setLeftIn(true)
        setRightIn(true)
      }, 960),
      window.setTimeout(() => {
        setUnderlineRun((n) => n + 1)
      }, 1160),
      window.setTimeout(() => {
        setPaperState('settled')
        window.scrollTo({ top: 0, behavior: 'auto' })
      }, 2050),
    )
  }, [clearAudioTimers, paperState])

  const handleRefold = useCallback(() => {
    unlockAudio()
    playPaperFoldRustle()
    clearAudioTimers()
    stopPressAmbience()
    setPaperState('folded')
    setLeftIn(false)
    setRightIn(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [clearAudioTimers])

  // Keyboard open (Enter / Space) while paper is folded
  useEffect(() => {
    if (paperState !== 'folded') return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        const tag = (event.target as HTMLElement | null)?.tagName
        if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') return
        event.preventDefault()
        handleOpenPaper()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleOpenPaper, paperState])

  // Returning visitors: start ambience only after first user interaction
  useEffect(() => {
    if (paperState !== 'settled') return
    const onFirstInteract = () => {
      unlockAudio()
      startPressAmbience()
      window.removeEventListener('pointerdown', onFirstInteract)
      window.removeEventListener('keydown', onFirstInteract)
    }
    window.addEventListener('pointerdown', onFirstInteract, { passive: true })
    window.addEventListener('keydown', onFirstInteract)
    return () => {
      window.removeEventListener('pointerdown', onFirstInteract)
      window.removeEventListener('keydown', onFirstInteract)
    }
  }, [paperState])

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      clearAudioTimers()
      stopPressAmbience()
    }
  }, [clearAudioTimers])

  // Gentle scroll-in rise + fade for returning settled visitors
  useEffect(() => {
    if (paperState !== 'settled') return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || typeof IntersectionObserver === 'undefined') {
      setLeftIn(true)
      setRightIn(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          if (entry.target === leftColRef.current) setLeftIn(true)
          if (entry.target === rightColRef.current) setRightIn(true)
          observer.unobserve(entry.target)
        }
      },
      { threshold: 0.08 },
    )
    if (leftColRef.current) observer.observe(leftColRef.current)
    if (rightColRef.current) observer.observe(rightColRef.current)
    return () => observer.disconnect()
  }, [paperState])

  const handleMarkLedger = () => {
    unlockAudio()
    playButtonClick()
    setTally((prev) => {
      if (prev >= TALLY_CAP) return prev
      const next = prev + 1
      try {
        window.localStorage.setItem(TALLY_STORAGE_KEY, String(next))
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  const handleUndoLedger = () => {
    unlockAudio()
    playButtonClick()
    setTally((prev) => {
      if (prev <= 0) return 0
      const next = prev - 1
      try {
        window.localStorage.setItem(TALLY_STORAGE_KEY, String(next))
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  // Single fountain-pen underline moment
  useEffect(() => {
    if (underlineRun === 0) return
    const path = strokeRef.current
    const pen = penRef.current
    const penBody = penBodyRef.current
    const penShade = penShadeRef.current
    const drop = dropRef.current
    if (!path || !pen || !penBody || !penShade || !drop) return

    const len = path.getTotalLength()
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reduced || len <= 0) {
      path.style.strokeDasharray = 'none'
      path.style.strokeDashoffset = '0'
      drop.setAttribute('opacity', '0.85')
      pen.setAttribute('opacity', '0')
      return
    }

    path.style.strokeDasharray = String(len)
    path.style.strokeDashoffset = String(len)
    drop.setAttribute('opacity', '0')
    pen.setAttribute('opacity', '0')

    let rafId = 0
    let cancelled = false

    const setPen = (x: number, y: number, op: number, lift = 0, tilt = 0) => {
      pen.setAttribute('transform', `translate(${x} ${y - lift}) scale(0.22)`)
      pen.setAttribute('opacity', String(op))
      penBody.setAttribute('transform', `rotate(${38 + tilt})`)
      penShade.setAttribute(
        'transform',
        `translate(${lift * 0.25} ${lift * 0.35})`,
      )
      penShade.setAttribute('opacity', String(Math.max(0.06, 0.18 - lift / 260)))
    }

    const startPt = path.getPointAtLength(0)
    const endPt = path.getPointAtLength(len)
    const startDelay = 40
    const drawDur = 580
    const liftDur = 200
    const t0 = performance.now()

    const tick = (now: number) => {
      if (cancelled) return
      const elapsed = now - t0

      if (elapsed < startDelay) {
        const k = elapsed / startDelay
        const lift = 55 * (1 - k)
        setPen(startPt.x, startPt.y, k, lift, -4 * (1 - k))
        rafId = requestAnimationFrame(tick)
        return
      }

      const drawElapsed = elapsed - startDelay
      if (drawElapsed < drawDur) {
        drop.setAttribute('opacity', '0.85')
        const raw = drawElapsed / drawDur
        const k = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2
        const pt = path.getPointAtLength(len * k)
        path.style.strokeDashoffset = String(len * (1 - k))
        setPen(pt.x, pt.y, 1, 0, Math.sin(k * Math.PI) * 5)
        rafId = requestAnimationFrame(tick)
        return
      }

      path.style.strokeDashoffset = '0'
      drop.setAttribute('opacity', '0.85')

      const liftElapsed = drawElapsed - drawDur
      if (liftElapsed < liftDur) {
        const k = liftElapsed / liftDur
        setPen(endPt.x + 28 * k, endPt.y, 1 - k, 70 * k, -6 * k)
        rafId = requestAnimationFrame(tick)
        return
      }

      pen.setAttribute('opacity', '0')
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
    }
  }, [underlineRun])

  const editionsPrinted = stats && stats.total > 0 ? stats.total : 0
  const totalAppsCounted =
    stats &&
    typeof stats.totalApplications === 'number' &&
    stats.totalApplications > 0
      ? stats.totalApplications
      : 0
  const hasLiveFigures = editionsPrinted > 0 || totalAppsCounted > 0

  const paperOverlays = (
    <>
      <svg className="broadsheet-grain-svg" aria-hidden="true">
        <filter id="newsprint-grain-filter">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#newsprint-grain-filter)" />
      </svg>
      <div className="broadsheet-showthrough" aria-hidden="true">
        <span>SITUATIONS SOUGHT &middot; MARKET REPORT &middot; LAHORE 2026</span>
        <span>CORRESPONDENCE FROM THE ARCHIVE &middot; EDITION LEDGER</span>
      </div>
      <div className="broadsheet-centre-crease" aria-hidden="true" />
      <div className="broadsheet-corner-curl" aria-hidden="true" />
    </>
  )

  if (paperState === 'folded') {
    return (
      <div className="broadsheet-stage broadsheet-stage-folded">
        <div className="broadsheet-desk-light" aria-hidden="true" />
        <div className="broadsheet-desk-dust" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <article
          className="broadsheet-folded-paper broadsheet-paper-surface"
          onClick={handleOpenPaper}
          role="region"
          aria-label="Folded edition of The Rozgar Times"
        >
          {paperOverlays}
          <div className="broadsheet-ear-row">
            <span className="broadsheet-press-stamp" aria-label="2026 Edition">
              2026 EDITION
            </span>
            <button
              type="button"
              className="broadsheet-sound-notice broadsheet-sound-boxed"
              onClick={(e) => {
                e.stopPropagation()
                onToggleMute()
              }}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            >
              {muted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
          <div className="broadsheet-title">The Rozgar Times</div>
          <div className="broadsheet-dateline">
            <span>Lahore, December 2026</span>
            <span>VOL. I, NO. 2026</span>
            <span>Price: Free</span>
          </div>
          <div className="broadsheet-folded-lead">
            <h1 className="broadsheet-headline">
              You looked for work all year. That is front-page&nbsp;news.
            </h1>
            <button
              type="button"
              className="broadsheet-notice-btn broadsheet-notice-btn-main broadsheet-open-btn"
              onClick={(e) => {
                e.stopPropagation()
                handleOpenPaper()
              }}
            >
              Open the paper
            </button>
          </div>
          <div className="broadsheet-fold-crease" aria-hidden="true" />
        </article>
      </div>
    )
  }

  return (
    <div className="broadsheet-stage">
      <div className="broadsheet-desk-light" aria-hidden="true" />
      <article
        className={`broadsheet-sheet broadsheet-paper-surface ${
          paperState === 'unfolding' ? 'broadsheet-sheet-unfolding' : 'broadsheet-sheet-settled'
        }`}
      >
        {paperOverlays}
        {paperState === 'unfolding' && (
          <div className="broadsheet-crease-sweep" aria-hidden="true" />
        )}
        {/* Masthead & dateline */}
        <header className="broadsheet-masthead">
          <div className="broadsheet-ear-row">
            <span
              className={`broadsheet-press-stamp ${
                paperState === 'unfolding' ? 'broadsheet-press-stamp-land' : ''
              }`}
              aria-label="2026 Press Edition"
            >
              2026 EDITION
            </span>
            <button
              type="button"
              className="broadsheet-sound-notice broadsheet-sound-boxed"
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            >
              {muted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>

          <div className="broadsheet-title">The Rozgar Times</div>

          <div className="broadsheet-dateline">
            <span>Lahore, December 2026</span>
            <span>VOL. I, NO. 2026</span>
            <span>Price: Free</span>
          </div>
        </header>

        {/* Three-column broadsheet body: Left rail, Centre lead (widest), Right rail */}
        <div className="broadsheet-columns">
          {/* Left rail: How it is printed */}
          <section
            id="how-printed"
            ref={leftColRef}
            className={`broadsheet-col broadsheet-col-left broadsheet-reveal ${leftIn ? 'broadsheet-reveal-in' : ''}`}
            aria-label="How it is printed"
          >
            <h2 className="broadsheet-col-head">How it is printed</h2>
            <ol className="broadsheet-steps">
              <li>
                <span className="broadsheet-step-num">1.</span>
                <span>Tell us your year.</span>
              </li>
              <li>
                <span className="broadsheet-step-num">2.</span>
                <span>Our presses set your persona, headlines and letter.</span>
              </li>
              <li>
                <span className="broadsheet-step-num">3.</span>
                <span>Your edition is filed in the archive, ready to share.</span>
              </li>
            </ol>

            <div className="broadsheet-ledger-box" aria-label="Press ledger">
              <h3 className="broadsheet-col-head">Press ledger</h3>
              <p className="broadsheet-ledger-line">
                Daily scratchpad for applications sent today. Filed on this
                device (max {TALLY_CAP}).
              </p>
              <div className="broadsheet-ledger-row">
                <button
                  type="button"
                  className="broadsheet-ledger-btn"
                  disabled={tally >= TALLY_CAP}
                  onClick={handleMarkLedger}
                >
                  Mark +1
                </button>
                <button
                  type="button"
                  className="broadsheet-ledger-btn"
                  disabled={tally === 0}
                  onClick={handleUndoLedger}
                >
                  Undo
                </button>
                <span className="broadsheet-ledger-count" aria-live="polite">
                  {tally} / {TALLY_CAP} {pluralLabel(tally, 'mark', 'marks')}
                </span>
              </div>
            </div>
          </section>

          {/* Centre column (widest): Kicker, Headline, Pen underline, Standfirst, Buttons */}
          <section
            className="broadsheet-col broadsheet-col-centre"
            aria-label="Front page lead"
          >
            <p className="broadsheet-kicker">Year-End Edition</p>
            <h1 className="broadsheet-headline">
              You looked for work all year. That is front-page&nbsp;news.
            </h1>

            <div className="broadsheet-pen-stage" aria-hidden="true">
              <svg
                className="broadsheet-pen-svg"
                viewBox="0 0 900 48"
                preserveAspectRatio="xMidYMid meet"
              >
                <defs>
                  <linearGradient id="front-pen-barrel">
                    <stop offset="0%" stopColor="#050505" />
                    <stop offset="30%" stopColor="#999" />
                    <stop offset="45%" stopColor="#333" />
                    <stop offset="100%" stopColor="#000" />
                  </linearGradient>
                  <linearGradient id="front-pen-metal">
                    <stop offset="0%" stopColor="#666" />
                    <stop offset="35%" stopColor="#fff" />
                    <stop offset="100%" stopColor="#777" />
                  </linearGradient>
                </defs>

                <circle
                  ref={dropRef}
                  cx={210}
                  cy={28}
                  r={3.5}
                  fill="#111"
                  opacity={0}
                />
                <path
                  ref={strokeRef}
                  d={UNDERLINE_D}
                  fill="none"
                  stroke="#111"
                  strokeWidth={4.8}
                  strokeLinecap="round"
                />

                {/* Exact fountain pen geometry & shadow from edition stage */}
                <g ref={penRef} opacity={0} style={{ pointerEvents: 'none' }}>
                  <path
                    ref={penShadeRef}
                    d="M0 0L90 -40L330 -170L345 -140L100 -15Z"
                    fill="#000"
                    opacity={0.3}
                  />
                  <g ref={penBodyRef} transform="rotate(38)">
                    <path
                      fill="url(#front-pen-metal)"
                      d="M0 0L-14 -48L-12 -70H12L14 -48Z"
                    />
                    <path d="M0 -4V-42" stroke="#222" />
                    <circle cy={-44} r={3} fill="#151515" />
                    <rect
                      x={-15}
                      y={-125}
                      width={30}
                      height={58}
                      rx={5}
                      fill="url(#front-pen-barrel)"
                    />
                    <rect
                      x={-21}
                      y={-134}
                      width={42}
                      height={12}
                      fill="url(#front-pen-metal)"
                    />
                    <rect
                      x={-22}
                      y={-400}
                      width={44}
                      height={268}
                      rx={20}
                      fill="url(#front-pen-barrel)"
                    />
                    <rect
                      x={-22}
                      y={-300}
                      width={44}
                      height={9}
                      fill="url(#front-pen-metal)"
                    />
                    <rect
                      x={17}
                      y={-385}
                      width={9}
                      height={130}
                      rx={4}
                      fill="url(#front-pen-metal)"
                    />
                  </g>
                </g>
              </svg>
            </div>

            <p className="broadsheet-standfirst">
              Your applications, interviews, comebacks, and a letter from your
              future self, set in print.
            </p>

            <div className="broadsheet-actions">
              <button
                type="button"
                className="broadsheet-notice-btn broadsheet-notice-btn-main"
                onClick={onOpenSample}
              >
                Read the sample edition
              </button>
              <button
                type="button"
                className="broadsheet-notice-btn broadsheet-notice-btn-secondary"
                onClick={onStartCreate}
              >
                Print yours
              </button>
            </div>
          </section>

          {/* Right rail: Archive ledger weather box + Recent editions + Index */}
          <aside
            id="archive-ledger"
            ref={rightColRef}
            className={`broadsheet-col broadsheet-col-right broadsheet-reveal ${rightIn ? 'broadsheet-reveal-in' : ''}`}
            aria-label="Archive ledger and recent editions"
          >
            {statsStatus === 'loading' || galleryStatus === 'loading' ? (
              <div className="broadsheet-weather-box" aria-live="polite">
                <h2 className="broadsheet-col-head">Archive ledger</h2>
                <p className="broadsheet-status">
                  Fetching the archive ledger.
                </p>
              </div>
            ) : (statsStatus === 'error' || galleryStatus === 'error') &&
              !hasLiveFigures &&
              gallery.length === 0 ? (
              <div className="broadsheet-weather-box" aria-live="polite">
                <h2 className="broadsheet-col-head">Archive ledger</h2>
                <p className="broadsheet-status">
                  Archive ledger could not be reached.
                </p>
                {onRetryArchive && (
                  <button
                    type="button"
                    className="broadsheet-retry-btn"
                    onClick={() => {
                      unlockAudio()
                      playButtonClick()
                      onRetryArchive()
                    }}
                  >
                    Retry
                  </button>
                )}
              </div>
            ) : !hasLiveFigures && gallery.length === 0 ? (
              <div className="broadsheet-weather-box" aria-live="polite">
                <h2 className="broadsheet-col-head">Archive ledger</h2>
                <p className="broadsheet-status">
                  No editions filed yet. Print the first.
                </p>
              </div>
            ) : (
              <>
                {hasLiveFigures && (
                  <div className="broadsheet-weather-box" aria-live="polite">
                    <h2 className="broadsheet-col-head">Archive ledger</h2>
                    <div className="broadsheet-figures">
                      {editionsPrinted > 0 && (
                        <div className="broadsheet-figure">
                          <span className="broadsheet-figure-num">
                            {editionsPrinted.toLocaleString()}
                          </span>
                          <span className="broadsheet-figure-label">
                            {pluralLabel(
                              editionsPrinted,
                              'edition printed',
                              'editions printed',
                            )}
                          </span>
                        </div>
                      )}
                      {totalAppsCounted > 0 && (
                        <div className="broadsheet-figure">
                          <span className="broadsheet-figure-num">
                            {totalAppsCounted.toLocaleString()}
                          </span>
                          <span className="broadsheet-figure-label">
                            {pluralLabel(
                              totalAppsCounted,
                              'application counted',
                              'applications counted',
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {gallery.length > 0 && (
                  <div className="broadsheet-classifieds" aria-live="polite">
                    <h2 className="broadsheet-col-head">Recent editions</h2>
                    <ul className="broadsheet-classified-list">
                      {gallery.slice(0, 6).map((item) => (
                        <li
                          key={item.slug}
                          className="broadsheet-classified-item"
                        >
                          <a
                            href={`/w/${item.slug}`}
                            className="broadsheet-classified-link"
                            onClick={(event) => {
                              event.preventDefault()
                              onOpenWrapped(item.slug)
                            }}
                          >
                            <span className="broadsheet-classified-head">
                              {getFirstName(item.display_name)}
                              {item.role ? `, ${item.role}` : ''}
                            </span>
                            <span className="broadsheet-classified-persona">
                              {item.persona}
                            </span>
                            <span className="broadsheet-classified-figures">
                              {item.applications.toLocaleString()}{' '}
                              {pluralLabel(
                                item.applications,
                                'application',
                                'applications',
                              )}{' '}
                              &middot; {item.interviews.toLocaleString()}{' '}
                              {pluralLabel(
                                item.interviews,
                                'interview',
                                'interviews',
                              )}{' '}
                              &mdash; Read edition
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            {/* Structural newspaper furniture: Index box */}
            <nav className="broadsheet-index-box" aria-label="Inside this issue">
              <h2 className="broadsheet-col-head">Index</h2>
              <ul className="broadsheet-index-list">
                <li>
                  <button
                    type="button"
                    className="broadsheet-index-link"
                    onClick={onOpenSample}
                  >
                    <span>Sample edition</span>
                    <span className="broadsheet-index-page">p. 2</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="broadsheet-index-link"
                    onClick={onStartCreate}
                  >
                    <span>Print yours</span>
                    <span className="broadsheet-index-page">p. 3</span>
                  </button>
                </li>
                <li>
                  <a href="#how-printed" className="broadsheet-index-link">
                    <span>How printed</span>
                    <span className="broadsheet-index-page">p. 1</span>
                  </a>
                </li>
                <li>
                  <a href="#archive-ledger" className="broadsheet-index-link">
                    <span>Archive</span>
                    <span className="broadsheet-index-page">p. 1</span>
                  </a>
                </li>
              </ul>
            </nav>
          </aside>
        </div>

        {/* Folio footer with quiet Refold notice */}
        <footer className="broadsheet-folio">
          <span>Page 1</span>
          <span>Printed with Netlify AI Gateway and Netlify Database</span>
          <span className="broadsheet-folio-right">
            <span>2026</span>
            <button
              type="button"
              className="broadsheet-refold-btn"
              onClick={handleRefold}
            >
              Refold
            </button>
          </span>
        </footer>
      </article>
    </div>
  )
}
