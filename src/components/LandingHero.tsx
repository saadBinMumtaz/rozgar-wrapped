import { motion, useReducedMotion } from 'framer-motion'
import type { GalleryItem, WrappedStats } from '../types/wrapped'
import { pluralLabel } from '../utils/format'

const CLASSIFIED_RULES = [
  'var(--card-persona)',
  'var(--card-numbers)',
  'var(--card-ratio)',
  'var(--card-peak)',
  'var(--card-move)',
] as const

const HERO_LINES = [
  { text: 'YOUR YEAR', accent: false },
  { text: 'IN JOB HUNT', accent: false },
  { text: 'WRAPPED.', accent: true },
] as const

const TICKER_ITEMS = [
  'APPLICATIONS',
  'INTERVIEWS',
  'REJECTIONS',
  'COMEBACKS',
  'OFFERS',
  '2026 CLASSIFIEDS',
] as const

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim()
  if (!trimmed) return 'Job Seeker'
  return trimmed.split(/\s+/)[0]
}

interface LandingHeroProps {
  stats: WrappedStats | null
  gallery: GalleryItem[]
  muted: boolean
  onToggleMute: () => void
  onStartCreate: () => void
  onOpenSample: () => void
  onOpenWrapped: (slug: string) => void
}

export default function LandingHero({
  stats,
  gallery,
  muted,
  onToggleMute,
  onStartCreate,
  onOpenSample,
  onOpenWrapped,
}: LandingHeroProps) {
  const prefersReducedMotion = Boolean(useReducedMotion())

  return (
    <div className="newsprint-landing">
      {/* Newspaper Front Page Hero */}
      <section className="frontpage-viewport">
        <header className="masthead">
          <div className="masthead-row">
            <span className="masthead-name mono-label">ROZGAR WRAPPED</span>
            <span className="masthead-dateline mono-label">
              LAHORE, DECEMBER 2026
            </span>
            <div className="masthead-right">
              <span className="mono-label">EST. 2026</span>
              <button
                type="button"
                className="sound-toggle-btn sound-toggle-paper"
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
            </div>
          </div>
          <div className="masthead-subbar mono-label">
            <span>VOL. 1, NO. 2026</span>
            <span>ANNUAL JOB HUNT EDITION</span>
          </div>
        </header>

        <div className="frontpage-columns">
          <div className="frontpage-lead">
            <h1
              className="frontpage-headline"
              aria-label="Your year in job hunt wrapped."
            >
              {HERO_LINES.map((line, i) => (
                <span className="hero-line-mask" key={line.text}>
                  <motion.span
                    className={`hero-line ${line.accent ? 'hero-line-vermilion' : ''}`}
                    initial={
                      prefersReducedMotion
                        ? { y: 0, opacity: 1 }
                        : { y: '28%', opacity: 0.2 }
                    }
                    animate={{ y: 0, opacity: 1 }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.26,
                      delay: prefersReducedMotion ? 0 : i * 0.04,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    {line.text}
                  </motion.span>
                </span>
              ))}
            </h1>

            <p className="frontpage-deck serif-italic">
              Sixty seconds. Your applications, rejections, comebacks and the
              letter your future self owes you.
            </p>

            <div className="frontpage-cta-row">
              <button
                type="button"
                className="btn-print btn-print-vermilion"
                onClick={onStartCreate}
              >
                Wrap my year
              </button>
              <button
                type="button"
                className="btn-print btn-print-outline"
                onClick={onOpenSample}
              >
                See a sample Wrapped
              </button>
            </div>

            {stats && stats.total >= 10 ? (
              <p className="frontpage-stats mono-label">
                {stats.total.toLocaleString()} YEARS WRAPPED SO FAR
              </p>
            ) : (
              <p className="frontpage-stats mono-label">
                BE ONE OF THE FIRST TO WRAP 2026
              </p>
            )}
          </div>

          {/* Right editorial column: 3 pinned printed posters */}
          <div className="frontpage-artefact-col">
            <div
              className="pinned-stack"
              onClick={onOpenSample}
              role="button"
              tabIndex={0}
              aria-label="Inspect Ayesha's sample 2026 Wrapped edition"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onOpenSample()
                }
              }}
            >
              <div className="pinned-poster pinned-poster-back">
                <div className="pinned-rule pinned-rule-teal" />
                <span className="mono-label pinned-kicker">07 / EDITION</span>
                <span className="pinned-title">ROZGAR WRAPPED</span>
                <span className="mono-label pinned-sub">AYESHA · 2026</span>
              </div>

              <div className="pinned-poster pinned-poster-mid">
                <div className="pinned-rule pinned-rule-ink" />
                <span className="mono-label pinned-kicker">02 / TALLY</span>
                <div className="pinned-numbers">
                  <div>
                    <strong>214</strong>
                    <span className="mono-label">APPS</span>
                  </div>
                  <div>
                    <strong>19</strong>
                    <span className="mono-label">INTERVIEWS</span>
                  </div>
                  <div>
                    <strong className="text-vermilion">1</strong>
                    <span className="mono-label">OFFER</span>
                  </div>
                </div>
              </div>

              <div className="pinned-poster pinned-poster-front">
                <div className="pinned-rule pinned-rule-vermilion" />
                <span className="mono-label pinned-kicker">01 / PERSONA</span>
                <span className="pinned-title">The Quiet Powerhouse</span>
                <span className="mono-label pinned-sub">
                  AYESHA · JUNIOR DEVELOPER
                </span>
              </div>
            </div>

            <span className="mono-label pinned-caption">
              FIG. 01 — TAP TO INSPECT SAMPLE EDITION
            </span>
          </div>
        </div>
      </section>

      {/* Classified Ticker Band */}
      <div className="classified-ticker" aria-hidden="true">
        <div className="marquee">
          <div className="marquee-track">
            {[0, 1].map((dup) => (
              <div className="ticker-half" key={dup}>
                {TICKER_ITEMS.map((word) => (
                  <span className="ticker-entry mono-label" key={`${dup}-${word}`}>
                    {word}
                    <span className="ticker-square" aria-hidden="true" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Classified Listings Gallery */}
      {gallery.length > 0 && (
        <section
          className="classifieds-section"
          aria-label="Community Wrapped classified listings"
        >
          <div className="classifieds-inner">
            <div className="classifieds-head">
              <span className="mono-label classifieds-kicker">
                SECTION B — CLASSIFIEDS
              </span>
              <h2 className="classifieds-title">Fresh off the press</h2>
            </div>

            <div className="classifieds-grid">
              {gallery.map((item, idx) => (
                <a
                  key={item.slug}
                  href={`/w/${item.slug}`}
                  className="classified-card"
                  style={{
                    borderTopColor:
                      CLASSIFIED_RULES[idx % CLASSIFIED_RULES.length],
                  }}
                  onClick={(event) => {
                    event.preventDefault()
                    onOpenWrapped(item.slug)
                  }}
                >
                  <div className="classified-meta mono-label">
                    <span>{getFirstName(item.display_name)}</span>
                    {item.role && <span>{item.role}</span>}
                  </div>
                  <h3 className="classified-persona">{item.persona}</h3>
                  <div className="classified-bottom">
                    <div className="classified-stats">
                      <div className="classified-stat">
                        <span className="classified-num">
                          {item.applications.toLocaleString()}
                        </span>
                        <span className="mono-label classified-unit">
                          {pluralLabel(item.applications, 'APP', 'APPS')}
                        </span>
                      </div>
                      <div className="classified-stat">
                        <span className="classified-num">
                          {item.interviews.toLocaleString()}
                        </span>
                        <span className="mono-label classified-unit">
                          {pluralLabel(
                            item.interviews,
                            'INTERVIEW',
                            'INTERVIEWS',
                          )}
                        </span>
                      </div>
                    </div>
                    <span className="mono-label classified-cta">
                      VIEW WRAPPED →
                    </span>
                  </div>
                </a>
              ))}

              {gallery.length < 6 && (
                <a
                  href="/create"
                  className={`classified-invite ${
                    gallery.length % 2 === 0 ? 'classified-invite-wide' : ''
                  }`}
                  onClick={(event) => {
                    event.preventDefault()
                    onStartCreate()
                  }}
                >
                  <span className="mono-label classified-invite-kicker">
                    YOUR AD HERE — OPEN SLOT
                  </span>
                  <div className="classified-invite-body">
                    <h3 className="classified-invite-title">
                      Your year belongs here. Wrap it.
                    </h3>
                    <p className="classified-invite-sub serif-italic">
                      Speak or type your 2026 numbers and publish your own
                      7-poster edition in sixty seconds.
                    </p>
                  </div>
                  <span className="mono-label classified-invite-cta">
                    PLACE YOUR LISTING →
                  </span>
                </a>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
