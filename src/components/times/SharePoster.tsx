import type { Ref } from 'react'
import type { WrappedEntry, WrappedNarrative } from '../../types/wrapped'
import { fmt, plural } from './layout'

interface SharePosterProps {
  entry: WrappedEntry
  narrative: WrappedNarrative
  posterRef: Ref<HTMLDivElement>
}

/**
 * Black and white newspaper share poster. It is rendered off screen and is
 * the node exported by "Download image" (2x pixel ratio gives 1200 by 630).
 */
export default function SharePoster({
  entry,
  narrative,
  posterRef,
}: SharePosterProps) {
  const a = entry.applications
  const v = entry.interviews
  return (
    <div className="export-poster" ref={posterRef} aria-hidden="true">
      <div className="export-poster-masthead">The Rozgar Times</div>
      <div className="export-poster-rule" />
      <div className="export-poster-dateline">
        LAHORE, DECEMBER 2026 &middot; YEAR-END EDITION
      </div>
      <div className="export-poster-headline">
        {fmt(a)} {plural(a, 'APPLICATION', 'APPLICATIONS')} SENT
      </div>
      <div className="export-poster-sub">
        {fmt(v)} {plural(v, 'interview call answers', 'interview calls answer')}{' '}
        back
      </div>
      <div className="export-poster-persona">
        {narrative.persona.toUpperCase()}
      </div>
      <div className="export-poster-foot">
        <span>
          {entry.display_name}
          {entry.role ? `, ${entry.role}` : ''}
        </span>
        <span>ROZGAR WRAPPED 2026</span>
      </div>
    </div>
  )
}
