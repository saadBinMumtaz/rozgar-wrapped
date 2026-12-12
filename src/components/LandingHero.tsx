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

const MARQUEE_TEXT =
  'APPLICATIONS ✦ INTERVIEWS ✦ REJECTIONS ✦ COMEBACKS ✦'

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim()
  if (!trimmed) return 'Job Seeker'
  return trimmed.split(/\s+/)[0]
}

interface LandingHeroProps {
  stats: WrappedStats | null
  gallery: GalleryItem[]
  onStartCreate: () => void
  onOpenSample: () => void
  onOpenWrapped: (slug: string) => void
}

export default function LandingHero({
  stats,
  gallery,
  onStartCreate,
  onOpenSample,
  onOpenWrapped,
}: LandingHeroProps) {
  const prefersReducedMotion = Boolean(useReducedMotion())

  return (
    <div className="cinema-landing">
      {/* Full-viewport dark cinematic hero */}
      <section className="hero-viewport">
        <span className="watermark-2026 watermark-hero" aria-hidden="true">
          2026
        </span>
        <div className="halftone-motif halftone-dark" aria-hidden="true" />
        <header className="hero-topbar">
          <span className="mono-label">ROZGAR WRAPPED</span>
          <span className="mono-label">2026</span>
        </header>

        <div className="hero-center">
          <h1 className="hero-headline" aria-label="Your year in job hunt wrapped.">
            {HERO_LINES.map((line, i) => (
              <span className="hero-line-mask" key={line.text}>
                <motion.span
                  className={`hero-line ${line.accent ? 'hero-line-violet' : ''}`}
                  initial={
                    prefersReducedMotion ? { y: 0, opacity: 1 } : { y: '105%', opacity: 0 }
                  }
                  animate={{ y: 0, opacity: 1 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.65,
                    delay: prefersReducedMotion ? 0 : i * 0.12,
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
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.5,
              delay: prefersReducedMotion ? 0 : 0.36,
            }}
          >
            Sixty seconds. Your applications, rejections, comebacks and the
            letter your future self owes you.
          </motion.p>

          <motion.div
            className="hero-cta-row"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.5,
              delay: prefersReducedMotion ? 0 : 0.48,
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

          {stats && stats.total > 0 && (
            <p className="hero-stats-mono mono-label">
              {String(stats.total).padStart(3, '0')} YEARS WRAPPED SO FAR
            </p>
          )}
        </div>
      </section>

      {/* Violet marquee strip */}
      <div className="hero-marquee-strip" aria-hidden="true">
        <div className="marquee">
          <div className="marquee-track">
            <span className="marquee-item">{MARQUEE_TEXT}</span>
            <span className="marquee-item">{MARQUEE_TEXT}</span>
            <span className="marquee-item">{MARQUEE_TEXT}</span>
          </div>
          <div className="marquee-track">
            <span className="marquee-item">{MARQUEE_TEXT}</span>
            <span className="marquee-item">{MARQUEE_TEXT}</span>
            <span className="marquee-item">{MARQUEE_TEXT}</span>
          </div>
        </div>
      </div>

      {/* Live colour-block gallery */}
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
                  <div className="color-block-meta mono-label">
                    <span>{getFirstName(item.display_name)}</span>
                    {item.role && <span>{item.role}</span>}
                  </div>
                  <h3 className="color-block-persona">{item.persona}</h3>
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
                        {pluralLabel(item.interviews, 'INTERVIEW', 'INTERVIEWS')}
                      </span>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
