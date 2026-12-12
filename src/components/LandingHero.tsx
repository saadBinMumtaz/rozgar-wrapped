import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import type { GalleryItem, WrappedStats } from '../types/wrapped'
import { pluralLabel } from '../utils/format'

const GALLERY_PALETTE = [
  'var(--card-persona)',
  'var(--card-numbers)',
  'var(--card-ratio)',
  'var(--card-peak)',
  'var(--card-move)',
  'var(--card-share)',
] as const

const HERO_LINES = [
  { text: 'YOUR YEAR', accent: false },
  { text: 'IN JOB HUNT', accent: false },
  { text: 'WRAPPED.', accent: true },
] as const

const MARQUEE_PHRASE =
  'APPLICATIONS ✦ INTERVIEWS ✦ REJECTIONS ✦ COMEBACKS ✦'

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
  const [parallax, setParallax] = useState({ x: 0, y: 0 })

  const handleHeroMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    if (prefersReducedMotion || window.innerWidth < 960) return
    const rect = event.currentTarget.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width - 0.5
    const ny = (event.clientY - rect.top) / rect.height - 0.5
    setParallax({ x: nx * 18, y: ny * 14 })
  }

  const handleHeroMouseLeave = () => {
    setParallax({ x: 0, y: 0 })
  }

  return (
    <div className="cinema-landing">
      {/* Full-viewport dark cinematic hero */}
      <section
        className="hero-viewport"
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
      >
        <div className="hero-aurora hero-aurora-violet" aria-hidden="true" />
        <div className="hero-aurora hero-aurora-lime" aria-hidden="true" />
        <span className="watermark-2026 watermark-hero" aria-hidden="true">
          2026
        </span>
        <div className="halftone-motif halftone-dark" aria-hidden="true" />

        <header className="hero-topbar">
          <span className="mono-label">ROZGAR WRAPPED</span>
          <div className="hero-topbar-right">
            <span className="mono-label">2026</span>
            <button
              type="button"
              className="sound-toggle-btn sound-toggle-dark"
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
        </header>

        <div className="hero-split">
          <div className="hero-center">
            <h1
              className="hero-headline"
              aria-label="Your year in job hunt wrapped."
            >
              {HERO_LINES.map((line, i) => (
                <span className="hero-line-mask" key={line.text}>
                  <motion.span
                    className={`hero-line ${line.accent ? 'hero-line-violet' : ''}`}
                    initial={
                      prefersReducedMotion
                        ? { y: 0, opacity: 1 }
                        : { y: '35%', opacity: 0.15 }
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

            <motion.p
              className="hero-support"
              initial={
                prefersReducedMotion ? { opacity: 1 } : { opacity: 0.25, y: 8 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.22,
                delay: prefersReducedMotion ? 0 : 0.06,
              }}
            >
              Sixty seconds. Your applications, rejections, comebacks and the
              letter your future self owes you.
            </motion.p>

            <motion.div
              className="hero-cta-row"
              initial={
                prefersReducedMotion ? { opacity: 1 } : { opacity: 0.25, y: 8 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.22,
                delay: prefersReducedMotion ? 0 : 0.08,
              }}
            >
              <button
                type="button"
                className="btn-pill btn-pill-lime"
                onClick={onStartCreate}
              >
                Wrap my year
              </button>
              <button
                type="button"
                className="btn-pill btn-pill-outline"
                onClick={onOpenSample}
              >
                See a sample Wrapped
              </button>
            </motion.div>

            {stats && stats.total >= 10 ? (
              <p className="hero-stats-natural">
                {stats.total.toLocaleString()} years wrapped so far
              </p>
            ) : (
              <p className="hero-stats-mono mono-label">
                BE ONE OF THE FIRST TO WRAP 2026
              </p>
            )}
          </div>

          {/* Tilted 3-card artefact stack (real demo data) */}
          <div className="hero-artefact-col">
            <div
              className="hero-artefact"
              onClick={onOpenSample}
              role="button"
              tabIndex={0}
              aria-label="Preview Ayesha's sample 2026 Wrapped deck"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onOpenSample()
                }
              }}
            >
              <div
                className="mini-card mini-card-violet"
                style={{
                  transform: `translate3d(${parallax.x * 0.45}px, ${parallax.y * 0.45}px, 0) rotate(8deg)`,
                }}
              >
                <span className="mono-label mini-kicker">07 / SHARE</span>
                <span className="mini-title">ROZGAR WRAPPED</span>
                <span className="mono-label mini-sub">AYESHA · 2026</span>
              </div>

              <div
                className="mini-card mini-card-coral"
                style={{
                  transform: `translate3d(${parallax.x * 0.75}px, ${parallax.y * 0.75}px, 0) rotate(-6deg)`,
                }}
              >
                <span className="mono-label mini-kicker">02 / NUMBERS</span>
                <div className="mini-numbers">
                  <div>
                    <strong>214</strong>
                    <span className="mono-label">APPS</span>
                  </div>
                  <div>
                    <strong>19</strong>
                    <span className="mono-label">INTERVIEWS</span>
                  </div>
                  <div>
                    <strong>1</strong>
                    <span className="mono-label">OFFER</span>
                  </div>
                </div>
              </div>

              <div
                className="mini-card mini-card-lime"
                style={{
                  transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) rotate(-2deg)`,
                }}
              >
                <span className="mono-label mini-kicker">01 / PERSONA</span>
                <span className="mini-title">THE QUIET POWERHOUSE</span>
                <span className="mono-label mini-sub">JUNIOR DEVELOPER</span>
              </div>
            </div>
            <span className="mono-label hero-artefact-hint">
              TAP THE CARDS
            </span>
          </div>
        </div>
      </section>

      {/* Seamless violet marquee strip (-50% exact loop) */}
      <div className="hero-marquee-strip" aria-hidden="true">
        <div className="marquee">
          <div className="marquee-track">
            <span className="marquee-item">{MARQUEE_PHRASE}</span>
            <span className="marquee-item">{MARQUEE_PHRASE}</span>
            <span className="marquee-item">{MARQUEE_PHRASE}</span>
            <span className="marquee-item">{MARQUEE_PHRASE}</span>
            <span className="marquee-item">{MARQUEE_PHRASE}</span>
            <span className="marquee-item">{MARQUEE_PHRASE}</span>
            <span className="marquee-item">{MARQUEE_PHRASE}</span>
            <span className="marquee-item">{MARQUEE_PHRASE}</span>
          </div>
        </div>
      </div>

      {/* Live colour-block gallery (max 2 columns on desktop) */}
      {gallery.length > 0 && (
        <section
          className="cinema-gallery"
          aria-label="Community Wrapped gallery"
        >
          <div className="cinema-gallery-inner">
            <div className="cinema-gallery-head">
              <span className="mono-label cinema-gallery-kicker">
                COMMUNITY ARCHIVE
              </span>
              <h2 className="cinema-gallery-title">Fresh off the press</h2>
            </div>

            <div className="cinema-gallery-grid">
              {gallery.map((item, idx) => (
                <a
                  key={item.slug}
                  href={`/w/${item.slug}`}
                  className="color-block-card"
                  style={{
                    backgroundColor:
                      GALLERY_PALETTE[idx % GALLERY_PALETTE.length],
                  }}
                  onClick={(event) => {
                    event.preventDefault()
                    onOpenWrapped(item.slug)
                  }}
                >
                  <div className="halftone-motif halftone-light" aria-hidden="true" />
                  <div className="color-block-meta mono-label">
                    <span>{getFirstName(item.display_name)}</span>
                    {item.role && <span>{item.role}</span>}
                  </div>
                  <h3 className="color-block-persona">{item.persona}</h3>
                  <div className="color-block-bottom">
                    <div className="color-block-stats">
                      <div className="color-block-stat">
                        <span className="color-block-num">
                          {item.applications.toLocaleString()}
                        </span>
                        <span className="mono-label color-block-unit">
                          {pluralLabel(item.applications, 'APP', 'APPS')}
                        </span>
                      </div>
                      <div className="color-block-stat">
                        <span className="color-block-num">
                          {item.interviews.toLocaleString()}
                        </span>
                        <span className="mono-label color-block-unit">
                          {pluralLabel(
                            item.interviews,
                            'INTERVIEW',
                            'INTERVIEWS',
                          )}
                        </span>
                      </div>
                    </div>
                    <span className="mono-label color-block-cta">
                      VIEW WRAPPED →
                    </span>
                  </div>
                </a>
              ))}

              {gallery.length < 6 && (
                <a
                  href="/create"
                  className={`gallery-invite-card ${
                    gallery.length % 2 === 0 ? 'gallery-invite-wide' : ''
                  }`}
                  onClick={(event) => {
                    event.preventDefault()
                    onStartCreate()
                  }}
                >
                  <span className="mono-label gallery-invite-kicker">
                    NEXT IN THE ARCHIVE
                  </span>
                  <div className="gallery-invite-body">
                    <h3 className="gallery-invite-title">
                      Your year belongs here. Wrap it.
                    </h3>
                    <p className="gallery-invite-sub">
                      Speak or type your 2026 numbers and get your own 7-card
                      deck in sixty seconds.
                    </p>
                  </div>
                  <span className="mono-label gallery-invite-cta">
                    START YOUR 2026 WRAPPED →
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
