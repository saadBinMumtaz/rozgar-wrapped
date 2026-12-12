import type { GalleryItem, WrappedStats } from '../types/wrapped'
import { pluralLabel } from '../utils/format'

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
  return (
    <div className="times-frontdoor">
      {/* Black stage framing the printed paper front page */}
      <section className="times-sheet-wrap">
        <div className="times-paper-sheet">
          <header className="times-sheet-masthead">
            <div className="times-sheet-meta mono-label">
              <span>VOL. 1, NO. 2026</span>
              <span>LAHORE, DECEMBER 2026</span>
              <button
                type="button"
                className="sound-toggle-btn sound-toggle-paper"
                onClick={onToggleMute}
                aria-pressed={muted}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                title={muted ? 'Unmute sounds' : 'Mute sounds'}
              >
                {muted ? 'Sound off' : 'Sound on'}
              </button>
            </div>
            <div className="times-sheet-title-banner">The Rozgar Times</div>
            <div className="times-sheet-double-rule" aria-hidden="true" />
            <div className="times-sheet-subline">
              <span>Year-End Edition</span>
              <span>
                {stats && stats.total >= 10
                  ? `${stats.total.toLocaleString()} editions printed`
                  : 'Be one of the first to print 2026'}
              </span>
            </div>
          </header>

          <div className="frontpage-columns">
            <div className="frontpage-lead">
              <h1 className="times-hero-headline">
                YOUR YEAR IN JOB HUNT, WRAPPED.
              </h1>

              <p className="frontpage-deck serif-italic">
                Sixty seconds. Your applications, rejections, comebacks and the
                letter your future self owes you — printed as a 2026 newspaper
                edition.
              </p>

              <div className="frontpage-cta-row">
                <button
                  type="button"
                  className="btn-print btn-print-ink"
                  onClick={onStartCreate}
                >
                  Wrap my year
                </button>
                <button
                  type="button"
                  className="btn-print btn-print-outline"
                  onClick={onOpenSample}
                >
                  See a sample edition
                </button>
              </div>
            </div>

            {/* Right column: black-and-white printed preview sheet */}
            <div className="frontpage-artefact-col">
              <div
                className="pinned-stack"
                onClick={onOpenSample}
                role="button"
                tabIndex={0}
                aria-label="Inspect Ayesha's sample 2026 edition of The Rozgar Times"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onOpenSample()
                  }
                }}
              >
                <div className="pinned-poster pinned-poster-back">
                  <div className="pinned-rule pinned-rule-ink" />
                  <span className="mono-label pinned-kicker">EDITION 01</span>
                  <span className="pinned-title">The Rozgar Times</span>
                  <span className="mono-label pinned-sub">AYESHA · 2026</span>
                </div>

                <div className="pinned-poster pinned-poster-mid">
                  <div className="pinned-rule pinned-rule-ink" />
                  <span className="mono-label pinned-kicker">THE TALLY</span>
                  <div className="pinned-numbers">
                    <div>
                      <strong>214</strong>
                      <span className="mono-label">APPS</span>
                    </div>
                    <div>
                      <strong>19</strong>
                      <span className="mono-label">CALLS</span>
                    </div>
                    <div>
                      <strong>1</strong>
                      <span className="mono-label">OFFER</span>
                    </div>
                  </div>
                </div>

                <div className="pinned-poster pinned-poster-front">
                  <div className="pinned-rule pinned-rule-ink" />
                  <span className="mono-label pinned-kicker">
                    PERSONA OF THE YEAR
                  </span>
                  <span className="pinned-title">The Quiet Powerhouse</span>
                  <span className="mono-label pinned-sub">
                    AYESHA · JUNIOR DEVELOPER
                  </span>
                </div>
              </div>

              <span className="mono-label pinned-caption">
                FIG. 01 — TAP TO OPEN SAMPLE EDITION
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Pure black & white classified ticker */}
      <div className="classified-ticker" aria-hidden="true">
        <div className="marquee">
          <div className="marquee-track">
            {[0, 1].map((dup) => (
              <div className="ticker-half" key={dup}>
                {TICKER_ITEMS.map((word) => (
                  <span
                    className="ticker-entry mono-label"
                    key={`${dup}-${word}`}
                  >
                    {word}
                    <span className="ticker-square" aria-hidden="true" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Classified Listings Gallery in Old Standard TT */}
      {gallery.length > 0 && (
        <section
          className="times-sheet-wrap"
          aria-label="Community Wrapped classified listings"
        >
          <div className="times-paper-sheet">
            <div className="classifieds-head">
              <span className="mono-label classifieds-kicker">
                SECTION B — SITUATIONS SOUGHT
              </span>
              <h2 className="classifieds-title">Fresh off the press</h2>
            </div>

            <div className="classifieds-grid">
              {gallery.map((item) => (
                <a
                  key={item.slug}
                  href={`/w/${item.slug}`}
                  className="classified-card"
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
                      READ EDITION →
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
                      Your year belongs here. Print it.
                    </h3>
                    <p className="classified-invite-sub serif-italic">
                      Speak or type your 2026 numbers and print your own edition
                      of The Rozgar Times.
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
