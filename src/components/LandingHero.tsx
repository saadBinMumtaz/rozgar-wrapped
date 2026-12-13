import { useEffect, useRef } from 'react'
import type { GalleryItem, WrappedStats } from '../types/wrapped'
import { pluralLabel } from '../utils/format'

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
  muted: boolean
  onToggleMute: () => void
  onStartCreate: () => void
  onOpenSample: () => void
  onOpenWrapped: (slug: string) => void
}

const UNDERLINE_D = 'M36 22 Q450 38 864 18'

export default function LandingHero({
  stats,
  statsStatus = 'ready',
  gallery,
  galleryStatus = 'ready',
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

  useEffect(() => {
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
      pen.setAttribute('transform', `translate(${x} ${y - lift}) scale(0.55)`)
      pen.setAttribute('opacity', String(op))
      penBody.setAttribute('transform', `rotate(${38 + tilt})`)
      penShade.setAttribute(
        'transform',
        `translate(${lift * 0.6} ${lift * 0.9})`,
      )
      penShade.setAttribute('opacity', String(Math.max(0.08, 0.3 - lift / 200)))
    }

    const startPt = path.getPointAtLength(0)
    const endPt = path.getPointAtLength(len)
    const startDelay = 240
    const drawDur = 920
    const liftDur = 280
    const t0 = performance.now()

    const tick = (now: number) => {
      if (cancelled) return
      const elapsed = now - t0

      if (elapsed < startDelay) {
        const k = elapsed / startDelay
        const lift = 60 * (1 - k)
        setPen(startPt.x, startPt.y, k, lift, -4 * (1 - k))
        rafId = requestAnimationFrame(tick)
        return
      }

      const drawElapsed = elapsed - startDelay
      if (drawElapsed < drawDur) {
        drop.setAttribute('opacity', '0.85')
        const raw = drawElapsed / drawDur
        // Same ease-in-out feel as edition pen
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
        setPen(endPt.x + 28 * k, endPt.y, 1 - k, 75 * k, -6 * k)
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
  }, [])

  const editionsPrinted = stats && stats.total > 0 ? stats.total : 0
  const totalAppsCounted =
    stats &&
    typeof stats.totalApplications === 'number' &&
    stats.totalApplications > 0
      ? stats.totalApplications
      : 0
  const hasLiveFigures = editionsPrinted > 0 || totalAppsCounted > 0

  return (
    <div className="times-frontdoor">
      <div className="times-sheet-wrap">
        <article className="times-paper-sheet times-sheet-unfold">
          {/* Masthead */}
          <header className="times-front-header">
            <div className="times-dateline-bar">
              <span>Lahore, December 2026</span>
              <span className="times-dateline-mid">Year-end edition</span>
              <button
                type="button"
                className="times-square-control"
                onClick={onToggleMute}
                aria-pressed={muted}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                title={muted ? 'Unmute sounds' : 'Mute sounds'}
              >
                {muted ? 'Sound: Off' : 'Sound: On'}
              </button>
            </div>

            <div className="times-masthead-wrap">
              <div className="times-masthead-title">The Rozgar Times</div>
            </div>
            <div className="times-double-rule" aria-hidden="true" />
            <div className="times-edition-subbar">
              <span>VOL. I &middot; NO. 2026</span>
              <span>
                {statsStatus === 'ready' && editionsPrinted >= 10
                  ? `${editionsPrinted.toLocaleString()} editions printed`
                  : 'Job Hunt Year-in-Review'}
              </span>
            </div>
          </header>

          {/* Front-page headline with single fountain-pen underline + primary actions */}
          <section className="times-lead-headline-block">
            <h1 className="times-front-h1">
              You looked for work all year. That is front-page news.
            </h1>

            <div className="times-pen-underline-stage" aria-hidden="true">
              <svg
                className="times-pen-underline-svg"
                viewBox="0 0 900 44"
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
                  cx={36}
                  cy={22}
                  r={4.2}
                  fill="#111"
                  opacity={0}
                />
                <path
                  ref={strokeRef}
                  d={UNDERLINE_D}
                  fill="none"
                  stroke="#111"
                  strokeWidth={6}
                  strokeLinecap="round"
                />

                {/* Same fountain pen geometry & shadow as the edition stage */}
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

            <div className="times-hero-cta-row">
              <button
                type="button"
                className="times-sheet-btn times-sheet-btn-primary times-hero-cta-main"
                onClick={onOpenSample}
              >
                Read the sample edition
              </button>
              <button
                type="button"
                className="times-sheet-btn times-hero-cta-secondary"
                onClick={onStartCreate}
              >
                Print yours
              </button>
            </div>
          </section>

          {/* How The Rozgar Times is printed + Live archive figures */}
          <section
            className="times-how-band"
            aria-label="How The Rozgar Times is printed"
          >
            <div className="times-how-notice">
              <div className="times-section-kicker">PRESS NOTICE</div>
              <h2 className="times-how-heading">
                How The Rozgar Times is printed
              </h2>
              <ol className="times-how-list">
                <li>
                  <span className="times-how-num">1.</span>
                  <span>
                    You tell your year, by voice in Urdu or English, or by form.
                  </span>
                </li>
                <li>
                  <span className="times-how-num">2.</span>
                  <span>
                    Netlify AI Gateway writes your persona, headlines and letter.
                  </span>
                </li>
                <li>
                  <span className="times-how-num">3.</span>
                  <span>
                    Netlify Database archives every edition, permanent share link
                    and gallery place.
                  </span>
                </li>
              </ol>
            </div>

            <aside
              className="times-archive-figures"
              aria-label="Live archive figures"
              aria-live="polite"
            >
              <div className="times-section-kicker">LIVE ARCHIVE LEDGER</div>
              {statsStatus === 'loading' ? (
                <p className="times-archive-status">
                  Reading the press ledger from Netlify Database…
                </p>
              ) : statsStatus === 'error' ? (
                <p className="times-archive-status">
                  Archive ledger unavailable right now. The sample edition still
                  opens above.
                </p>
              ) : hasLiveFigures ? (
                <div className="times-archive-grid">
                  {editionsPrinted > 0 && (
                    <div className="times-archive-stat">
                      <span className="times-archive-num">
                        {editionsPrinted.toLocaleString()}
                      </span>
                      <span className="times-archive-label">
                        {pluralLabel(
                          editionsPrinted,
                          'Edition printed',
                          'Editions printed',
                        )}
                      </span>
                    </div>
                  )}
                  {totalAppsCounted > 0 && (
                    <div className="times-archive-stat">
                      <span className="times-archive-num">
                        {totalAppsCounted.toLocaleString()}
                      </span>
                      <span className="times-archive-label">
                        {pluralLabel(
                          totalAppsCounted,
                          'Application counted',
                          'Applications counted',
                        )}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="times-archive-status">
                  No reader editions archived yet. Print yours to open the 2026
                  ledger.
                </p>
              )}
              <p className="times-archive-footnote">
                {statsStatus === 'error'
                  ? 'Netlify Database offline in this session.'
                  : 'Read live from Netlify Database.'}
              </p>
            </aside>
          </section>

          {/* Recent reader editions */}
          <section
            className="times-gallery-block"
            aria-label="Recent reader editions"
            aria-live="polite"
          >
            <div className="times-section-bar">
              <h2 className="times-gallery-heading">Recent editions</h2>
              <span className="times-dateline-mid">Fresh off the press</span>
            </div>

            {galleryStatus === 'loading' ? (
              <div className="times-archive-notice-box">
                <p className="times-archive-status">
                  Fetching recent editions from the archive…
                </p>
              </div>
            ) : galleryStatus === 'error' ? (
              <div className="times-archive-notice-box">
                <p className="times-archive-status">
                  Recent editions could not be loaded right now. Read the sample
                  edition above or print yours.
                </p>
              </div>
            ) : gallery.length === 0 ? (
              <div className="times-archive-notice-box">
                <p className="times-archive-status">
                  No reader editions in the archive yet. Be the first to go to
                  press.
                </p>
              </div>
            ) : (
              <div className="times-edition-cols">
                {gallery.map((item) => (
                  <a
                    key={item.slug}
                    href={`/w/${item.slug}`}
                    className="times-edition-item"
                    onClick={(event) => {
                      event.preventDefault()
                      onOpenWrapped(item.slug)
                    }}
                  >
                    <span className="times-edition-byline">
                      {getFirstName(item.display_name)}
                      {item.role ? ` — ${item.role}` : ''}
                    </span>
                    <h3 className="times-edition-persona">{item.persona}</h3>
                    <div className="times-edition-ledger">
                      <div>
                        <strong>{item.applications.toLocaleString()}</strong>
                        <span className="mono-label">
                          {pluralLabel(
                            item.applications,
                            'APPLICATION',
                            'APPLICATIONS',
                          )}
                        </span>
                      </div>
                      <div>
                        <strong>{item.interviews.toLocaleString()}</strong>
                        <span className="mono-label">
                          {pluralLabel(
                            item.interviews,
                            'INTERVIEW',
                            'INTERVIEWS',
                          )}
                        </span>
                      </div>
                    </div>
                    <span className="times-edition-read">Read edition →</span>
                  </a>
                ))}
              </div>
            )}
          </section>
        </article>
      </div>
    </div>
  )
}
