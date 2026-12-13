import { useMemo, useRef, useState } from 'react'
import type { WrappedEntry, WrappedNarrative } from '../../types/wrapped'
import { exportFrontPagePng } from '../../utils/exportFrontPage'
import { pluralLabel } from '../../utils/format'
import { playButtonClick, unlockAudio } from '../../utils/sound'
import NewspaperPage from './NewspaperPage'
import { PAGE_W, buildModel } from './layout'

interface ScanChoiceProps {
  entry: WrappedEntry
  narrative: WrappedNarrative
  slug: string
  editionNumber?: number | null
  archiveTotal?: number | null
  archivePercentile?: number | null
  muted: boolean
  onToggleMute: () => void
  onReadEdition: () => void
  onPrintOwn: () => void
  onToast?: (message: string) => void
}

export default function ScanChoice({
  entry,
  narrative,
  slug,
  editionNumber = null,
  archiveTotal = null,
  archivePercentile = null,
  muted,
  onToggleMute,
  onReadEdition,
  onPrintOwn,
  onToast,
}: ScanChoiceProps) {
  const model = useMemo(
    () => buildModel(entry, narrative, slug, { editionNumber }),
    [entry, narrative, slug, editionNumber],
  )
  const editionBadge =
    slug === 'demo'
      ? 'Sample edition'
      : editionNumber
        ? `Edition No. ${editionNumber}`
        : 'Year-end edition'
  const archiveStanding =
    slug === 'demo'
      ? null
      : archiveTotal !== null &&
          archiveTotal >= 10 &&
          archivePercentile !== null
        ? `More applications than ${archivePercentile}% of editions in the archive.`
        : editionNumber && archiveTotal && archiveTotal > 0
          ? `Edition No. ${editionNumber} of ${archiveTotal} in the archive so far.`
          : null
  const hiddenSvgRef = useRef<SVGSVGElement | null>(null)
  const [isDownloading, setIsDownloading] = useState(false)

  const name = entry.display_name.trim() || 'Correspondent'
  const isLocalDev =
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location.hostname)
  const canonicalOrigin =
    typeof window !== 'undefined' && !isLocalDev
      ? window.location.origin
      : 'https://rozgar-wrapped.netlify.app'
  const scanUrl = `${canonicalOrigin}/w/${slug}?scan=1`

  const handleDownload = async () => {
    unlockAudio()
    playButtonClick()
    setIsDownloading(true)
    try {
      const { usedFallbackFonts } = await exportFrontPagePng(
        hiddenSvgRef.current,
        model,
        scanUrl,
      )
      onToast?.(
        usedFallbackFonts
          ? 'Front page saved (fallback fonts used).'
          : 'Front page saved as PNG.',
      )
    } catch {
      onToast?.('Could not export the front page right now.')
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <div className="scan-choice-stage">
      <article className="scan-choice-sheet">
        <header className="times-front-header">
          <div className="times-dateline-bar">
            <span>Lahore, December 2026 &middot; {editionBadge}</span>
            <button
              type="button"
              className="times-square-control"
              onClick={onToggleMute}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            >
              {muted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
          <div className="scan-choice-masthead">The Rozgar Times</div>
          <div className="times-double-rule" aria-hidden="true" />
        </header>

        <div className="scan-choice-body">
          <h1 className="scan-choice-title">
            You have scanned {name}&rsquo;s edition.
          </h1>
          <p className="scan-choice-summary">
            <strong>{narrative.persona}</strong> &middot;{' '}
            {entry.applications.toLocaleString()}{' '}
            {pluralLabel(entry.applications, 'application', 'applications')}{' '}
            &middot; {entry.interviews.toLocaleString()}{' '}
            {pluralLabel(entry.interviews, 'interview', 'interviews')} &middot;{' '}
            {entry.offers.toLocaleString()}{' '}
            {pluralLabel(entry.offers, 'offer', 'offers')}
          </p>
          {archiveStanding && (
            <p className="scan-choice-standing">{archiveStanding}</p>
          )}

          <div className="scan-choice-actions">
            <button
              type="button"
              className="times-sheet-btn times-sheet-btn-primary scan-choice-btn"
              onClick={() => {
                unlockAudio()
                playButtonClick()
                onReadEdition()
              }}
            >
              Read {name}&rsquo;s edition
            </button>
            <button
              type="button"
              className="times-sheet-btn scan-choice-btn"
              onClick={() => {
                unlockAudio()
                playButtonClick()
                onPrintOwn()
              }}
            >
              Print yours
            </button>
            <button
              type="button"
              className="times-sheet-btn scan-choice-btn"
              disabled={isDownloading}
              onClick={() => void handleDownload()}
            >
              {isDownloading ? 'Saving front page…' : 'Download front page PNG'}
            </button>
          </div>
          <p className="scan-choice-colophon">
            Persona and letter generated via Netlify AI Gateway. Archived in Netlify Database.
          </p>
        </div>
      </article>

      {/* Hidden full SVG sheet for direct front-page PNG export from the choice screen */}
      <svg
        ref={hiddenSvgRef}
        className="scan-hidden-svg"
        viewBox={`0 ${model.pageTop} ${PAGE_W} ${model.pageHeight}`}
        aria-hidden="true"
      >
        <NewspaperPage model={model} />
      </svg>
    </div>
  )
}
