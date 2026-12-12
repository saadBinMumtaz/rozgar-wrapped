import { useEffect, useMemo, useRef, useState } from 'react'
import type { WrappedEntry, WrappedNarrative } from '../../types/wrapped'
import { playButtonClick, unlockAudio } from '../../utils/sound'
import NewspaperPage from './NewspaperPage'
import SharePoster from './SharePoster'
import { PAGE_W, buildModel, frameBox } from './layout'

export interface TimesStageProps {
  entry: WrappedEntry
  narrative: WrappedNarrative
  slug: string
  muted: boolean
  onToggleMute: () => void
  onClose: () => void
  onMakeMine?: () => void
  onCopyLink?: () => void
  onDownloadCard?: (node: HTMLElement | null) => void
  isDownloading?: boolean
}

export default function TimesStage({
  entry,
  narrative,
  slug,
  muted,
  onToggleMute,
  onClose,
  onMakeMine,
  onCopyLink,
  onDownloadCard,
  isDownloading = false,
}: TimesStageProps) {
  const model = useMemo(
    () => buildModel(entry, narrative, slug),
    [entry, narrative, slug],
  )
  const mainRef = useRef<HTMLElement | null>(null)
  const posterRef = useRef<HTMLDivElement | null>(null)
  const [aspect, setAspect] = useState(0.7)

  // Lock page scroll while the newspaper is open
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  // Make sure the three newspaper fonts are requested early
  useEffect(() => {
    if (!document.fonts) return
    void Promise.all([
      document.fonts.load('110px UnifrakturMaguntia'),
      document.fonts.load('700 24px "Old Standard TT"'),
      document.fonts.load('60px "Reenie Beanie"'),
    ]).catch(() => undefined)
  }, [])

  // Track the stage aspect ratio so the page is always fully framed
  useEffect(() => {
    const el = mainRef.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (w > 0 && h > 0) setAspect(w / h)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const box = frameBox(
    { x: 0, y: model.pageTop, w: PAGE_W, h: model.pageHeight },
    aspect,
    1.04,
  )

  return (
    <div className="times-stage" role="region" aria-label="The Rozgar Times">
      <header className="times-header">
        <span className="times-brand">The Rozgar Times</span>
        <div className="times-header-controls">
          <button
            type="button"
            className="times-btn times-btn-square"
            onClick={onToggleMute}
            aria-pressed={muted}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? 'Sound off' : 'Sound on'}
          </button>
          <button
            type="button"
            className="times-btn times-btn-square"
            onClick={onClose}
            aria-label="Close the newspaper"
          >
            Close
          </button>
        </div>
      </header>

      <main className="times-main" ref={mainRef}>
        <svg
          className="times-svg"
          viewBox={box.join(' ')}
          role="img"
          aria-label={`The Rozgar Times, year-end edition for ${entry.display_name}`}
        >
          <NewspaperPage model={model} />
        </svg>
      </main>

      <nav className="times-nav" aria-label="Edition actions">
        {onMakeMine && (
          <button
            type="button"
            className="times-btn"
            onClick={() => {
              unlockAudio()
              playButtonClick()
              onMakeMine()
            }}
          >
            Make your own
          </button>
        )}
        <button
          type="button"
          className="times-btn"
          disabled={isDownloading}
          onClick={() => {
            unlockAudio()
            playButtonClick()
            onDownloadCard?.(posterRef.current)
          }}
        >
          {isDownloading ? 'Saving image' : 'Download image'}
        </button>
        <button
          type="button"
          className="times-btn"
          onClick={() => {
            unlockAudio()
            playButtonClick()
            onCopyLink?.()
          }}
        >
          Copy link
        </button>
      </nav>

      <SharePoster entry={entry} narrative={narrative} posterRef={posterRef} />
    </div>
  )
}
