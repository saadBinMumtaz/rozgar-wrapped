import { useEffect, useRef, useState } from 'react'
import type { GalleryItem, WrappedStats } from '../types/wrapped'
import { pluralLabel } from '../utils/format'
import { playButtonClick, playStampThud, unlockAudio } from '../utils/sound'

const TALLY_STORAGE_KEY = 'rozgar_times_daily_tally'

const REJECTION_WORDS: Array<{ text: string; keep: boolean }> = [
  { text: 'Thank', keep: false },
  { text: 'you', keep: false },
  { text: 'for', keep: false },
  { text: 'your', keep: true },
  { text: 'interest', keep: false },
  { text: 'in', keep: false },
  { text: 'our', keep: false },
  { text: 'team.', keep: false },
  { text: 'While', keep: false },
  { text: 'your', keep: false },
  { text: 'skills', keep: true },
  { text: 'and', keep: true },
  { text: 'persistence', keep: true },
  { text: 'stood', keep: true },
  { text: 'out,', keep: true },
  { text: 'we', keep: false },
  { text: 'have', keep: false },
  { text: 'decided', keep: false },
  { text: 'to', keep: false },
  { text: 'move', keep: false },
  { text: 'forward', keep: false },
  { text: 'with', keep: false },
  { text: 'other', keep: false },
  { text: 'candidates.', keep: false },
  { text: 'We', keep: false },
  { text: 'encourage', keep: false },
  { text: 'you', keep: true },
  { text: 'to', keep: true },
  { text: 'keep', keep: true },
  { text: 'applying', keep: true },
  { text: 'and', keep: false },
  { text: 'wish', keep: false },
  { text: 'you', keep: false },
  { text: 'well.', keep: false },
]

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim()
  if (!trimmed) return 'Correspondent'
  return trimmed.split(/\s+/)[0]
}

function readStoredTally(): number {
  try {
    const raw = window.localStorage.getItem(TALLY_STORAGE_KEY)
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : 0
  } catch {
    return 0
  }
}

function getTallyMilestone(count: number): { note: string; stamp: string | null } {
  if (count >= 25) {
    return {
      note: 'Twenty-five marks on the press. That is pure nerve.',
      stamp: 'UNSTOPPABLE',
    }
  }
  if (count >= 10) {
    return {
      note: 'Ten sent. The odds bend toward the ones who keep showing up.',
      stamp: 'ON A ROLL',
    }
  }
  if (count >= 5) {
    return {
      note: 'Five marked. A full gate of ink — momentum is real.',
      stamp: 'STILL KNOCKING',
    }
  }
  if (count >= 1) {
    return {
      note: `${count} ${count === 1 ? 'application' : 'applications'} marked. Keep the press warm.`,
      stamp: null,
    }
  }
  return {
    note: 'Tap the press to scratch a tally mark for today.',
    stamp: null,
  }
}

function TallyMarksSvg({ count }: { count: number }) {
  const capped = Math.min(count, 40)
  const groups = Math.ceil(capped / 5)
  const paths: string[] = []

  for (let g = 0; g < groups; g++) {
    const row = Math.floor(g / 5)
    const col = g % 5
    const gx = 8 + col * 52
    const gy = 8 + row * 34
    const inGroup = Math.min(5, capped - g * 5)

    for (let k = 0; k < Math.min(4, inGroup); k++) {
      paths.push(`M${gx + k * 9} ${gy}v24`)
    }
    if (inGroup === 5) {
      paths.push(`M${gx - 4} ${gy + 22}L${gx + 31} ${gy + 2}`)
    }
  }

  const rows = Math.max(1, Math.ceil(groups / 5))
  const height = rows * 34 + 10

  return (
    <svg
      className="tally-svg"
      viewBox={`0 0 270 ${height}`}
      role="img"
      aria-label={`${count} tally ${count === 1 ? 'mark' : 'marks'}`}
    >
      <path
        d={paths.join(' ')}
        stroke="#151515"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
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
  const [redactedAll, setRedactedAll] = useState(false)
  const [inkedWords, setInkedWords] = useState<Record<number, boolean>>({})
  const [pressName, setPressName] = useState('')
  const [tally, setTally] = useState<number>(() => readStoredTally())
  const [wantedVisible, setWantedVisible] = useState(false)
  const wantedRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const node = wantedRef.current
    if (!node) return
    if (
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setWantedVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setWantedVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.25 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const toggleWord = (idx: number) => {
    setInkedWords((prev) => ({ ...prev, [idx]: !prev[idx] }))
  }

  const handleMarkTally = () => {
    unlockAudio()
    const next = tally + 1
    setTally(next)
    try {
      window.localStorage.setItem(TALLY_STORAGE_KEY, String(next))
    } catch {
      // Ignore storage errors
    }
    if (next === 5 || next === 10 || next === 25) {
      playStampThud()
    } else {
      playButtonClick()
    }
  }

  const milestone = getTallyMilestone(tally)
  const headlineName = (pressName.trim() || 'YOUR NAME').toUpperCase()
  const headlineLines = [`${headlineName},`, 'STILL STANDING.']
  const editionsPrinted = stats && stats.total > 0 ? stats.total : 0
  const totalAppsCounted =
    stats && typeof stats.totalApplications === 'number' && stats.totalApplications > 0
      ? stats.totalApplications
      : 0
  const hasLiveFigures = editionsPrinted > 0 || totalAppsCounted > 0

  return (
    <div className="times-frontdoor">
      <div className="times-sheet-wrap">
        <article className="times-paper-sheet times-sheet-unfold">
          {/* Top dateline + printed square sound toggle */}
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
                {stats && stats.total >= 10
                  ? `${stats.total.toLocaleString()} editions printed`
                  : 'Special Job Hunt Year-in-Review'}
              </span>
            </div>
          </header>

          {/* Front-page headline with pen-drawn double underline */}
          <section className="times-lead-headline-block">
            <h1 className="times-front-h1">
              You looked for work all year. That is front-page news.
            </h1>
            <div className="times-underline-stage" aria-hidden="true">
              <svg
                className="times-underline-svg"
                viewBox="0 0 900 28"
                preserveAspectRatio="none"
              >
                <path
                  className="times-underline-path times-underline-1"
                  d="M12 10 Q450 18 888 8"
                />
                <path
                  className="times-underline-path times-underline-2"
                  d="M28 21 Q450 26 872 19"
                />
              </svg>
              <span className="times-underline-nib" />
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

          {/* Printed notice: How The Rozgar Times is printed + live archive figures */}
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

          {/* Three editorial columns with hairline dividers */}
          <section className="times-three-cols" aria-label="About The Rozgar Times">
            <div className="times-col">
              <p className="times-dropcap">
                Every application sent at midnight, every polite rejection, and
                every interview call that made your heart jump belongs on the
                record. Speak or write your year in Urdu or English, and our
                press turns it into a black-and-white edition of The Rozgar
                Times.
              </p>
            </div>

            <div className="times-col">
              <h2 className="times-col-heading">What gets printed</h2>
              <ul className="times-col-list">
                <li>Your totals set in front-page display type</li>
                <li>Monthly classifieds or real year-at-a-glance sections</li>
                <li>A Market Report chart and a letter from your future self</li>
                <li>An animated fountain-pen reading and downloadable sheet</li>
              </ul>
            </div>

            <div className="times-col times-col-cta">
              <h2 className="times-col-heading">Go to press</h2>
              <p className="times-col-note">
                Sixty seconds from your numbers to a shareable, printable
                edition.
              </p>
              <div className="times-col-buttons">
                <button
                  type="button"
                  className="times-sheet-btn times-sheet-btn-primary"
                  onClick={onOpenSample}
                >
                  Read the sample edition
                </button>
                <button
                  type="button"
                  className="times-sheet-btn"
                  onClick={onStartCreate}
                >
                  Print yours
                </button>
              </div>
            </div>
          </section>

          <div className="times-hairline" aria-hidden="true" />

          {/* Interactive redacted rejection letter */}
          <section
            className="times-redacted-section"
            aria-label="Interactive rejection letter"
          >
            <div className="times-section-bar">
              <h2 className="times-col-heading">
                Notice to Correspondents — Hover or tap words to redact
              </h2>
              <button
                type="button"
                className="times-sheet-btn times-sheet-btn-compact"
                onClick={() => {
                  unlockAudio()
                  playButtonClick()
                  setRedactedAll((prev) => !prev)
                }}
              >
                {redactedAll ? 'Restore letter' : 'Read between the lines'}
              </button>
            </div>

            <p className="times-redacted-body">
              {REJECTION_WORDS.map((word, idx) => {
                const isRedacted = redactedAll
                  ? !word.keep
                  : Boolean(inkedWords[idx])
                const isKeptReveal = redactedAll && word.keep
                return (
                  <span key={`${word.text}-${idx}`}>
                    <button
                      type="button"
                      className={`redact-word ${
                        isRedacted
                          ? 'redact-word-inked'
                          : isKeptReveal
                            ? 'redact-word-kept'
                            : ''
                      }`}
                      onClick={() => toggleWord(idx)}
                      aria-pressed={isRedacted}
                    >
                      {word.text}
                    </button>{' '}
                  </span>
                )
              })}
            </p>

            {redactedAll && (
              <p className="times-hand-reveal">
                They saw it. Keep knocking.
              </p>
            )}
          </section>

          <div className="times-hairline" aria-hidden="true" />

          {/* Two interactive press boxes: Headline Typesetter + Daily Tally */}
          <section className="times-two-boxes">
            <div className="times-press-box">
              <div className="times-box-kicker mono-label">
                <span>COMPOSING ROOM</span>
                <span>LEAD TYPE</span>
              </div>
              <h2 className="times-col-heading">Set your own headline</h2>
              <label className="times-box-label" htmlFor="press-name-input">
                Type a name to set it in front-page display type:
              </label>
              <input
                id="press-name-input"
                type="text"
                maxLength={24}
                placeholder="e.g. Ayesha"
                value={pressName}
                onChange={(e) => setPressName(e.target.value)}
                className="times-box-input"
              />
              <div className="times-typeset-frame">
                <div className="times-typeset-output" aria-live="polite">
                  {headlineLines.map((line, lineIdx) => (
                    <span className="times-typeset-line" key={lineIdx}>
                      {line.split(' ').map((word, wIdx) => (
                        <span
                          className="times-typeset-word"
                          key={`${pressName}-${lineIdx}-${wIdx}`}
                        >
                          {word.split('').map((ch, cIdx) => (
                            <span
                              key={`${pressName}-${lineIdx}-${wIdx}-${cIdx}`}
                              className="times-typeset-char"
                              style={{
                                animationDelay: `${Math.min(
                                  (lineIdx * 8 + wIdx * 5 + cIdx) * 18,
                                  260,
                                )}ms`,
                              }}
                            >
                              {ch}
                            </span>
                          ))}
                        </span>
                      ))}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="times-sheet-btn"
                onClick={onStartCreate}
              >
                Print this edition
              </button>
            </div>

            <div className="times-press-box times-tally-box">
              <div className="times-box-kicker mono-label">
                <span>DAILY PRESS LEDGER</span>
                <span>KEPT IN THIS BROWSER</span>
              </div>
              <h2 className="times-col-heading">
                Sent an application today? Mark it.
              </h2>
              <div className="times-tally-row">
                <button
                  type="button"
                  className="times-sheet-btn times-sheet-btn-compact"
                  onClick={handleMarkTally}
                >
                  Mark +1 ({tally})
                </button>
                {milestone.stamp && (
                  <span className="times-milestone-stamp" role="status">
                    {milestone.stamp}
                  </span>
                )}
              </div>
              <div className="times-tally-slate">
                <TallyMarksSvg count={tally} />
                {tally === 0 && (
                  <span className="times-tally-empty">
                    Blank ledger — first mark awaits.
                  </span>
                )}
              </div>
              <p className="times-tally-note">{milestone.note}</p>
            </div>
          </section>

          {/* Fresh off the press gallery columns */}
          <div className="times-double-rule" aria-hidden="true" />
          <section
            className="times-gallery-block"
            aria-label="Fresh off the press editions"
            aria-live="polite"
          >
            <div className="times-section-bar">
              <h2 className="times-gallery-heading">Fresh off the press</h2>
              <span className="times-dateline-mid">Recent reader editions</span>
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
                <button
                  type="button"
                  className="times-sheet-btn times-sheet-btn-compact"
                  onClick={onStartCreate}
                >
                  Print yours
                </button>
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

                {gallery.length < 6 && (
                  <a
                    href="/create"
                    className="times-edition-item times-edition-invite"
                    onClick={(event) => {
                      event.preventDefault()
                      onStartCreate()
                    }}
                  >
                    <span className="times-edition-byline">OPEN COLUMN</span>
                    <h3 className="times-edition-persona">
                      Your year belongs in print.
                    </h3>
                    <p className="times-edition-stats">
                      Speak or type your 2026 numbers in sixty seconds and join
                      the archive.
                    </p>
                    <span className="times-edition-read">Print yours →</span>
                  </a>
                )}
              </div>
            )}
          </section>

          {/* Wanted dashed box with scroll-triggered handwritten reveal */}
          <section
            ref={wantedRef}
            className={`times-wanted-box ${
              wantedVisible ? 'times-wanted-visible' : ''
            }`}
            aria-label="Place your classified ad"
          >
            <div className="times-box-kicker times-wanted-kicker mono-label">
              <span>CLASSIFIED NOTICE</span>
              <span>BOX 2026</span>
            </div>
            <div className="times-wanted-hand">
              <span className="times-wanted-line times-wanted-line-1">
                Wanted: one fair chance.
              </span>
              <span className="times-wanted-line times-wanted-line-2">
                This space is yours.
              </span>
            </div>
            <div className="times-wanted-foot">
              <p className="times-tally-note">
                Set in handwriting on newsprint — ready to share or print.
              </p>
              <button
                type="button"
                className="times-sheet-btn"
                onClick={onStartCreate}
              >
                Place your ad
              </button>
            </div>
          </section>
        </article>
      </div>
    </div>
  )
}
