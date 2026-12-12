import { useCallback, useEffect, useRef, useState } from 'react'
import CreateForm from './components/CreateForm'
import GeneratingScreen from './components/GeneratingScreen'
import LandingHero from './components/LandingHero'
import ScanChoice from './components/times/ScanChoice'
import TimesStage from './components/times/TimesStage'
import { getStoredPhoto, setPhotoOwner } from './utils/halftone'
import {
  isSoundMuted,
  playButtonClick,
  playCopyBlip,
  playDeckOpenChime,
  setSoundMuted,
  unlockAudio,
} from './utils/sound'
import type {
  GalleryItem,
  WrappedFormInput,
  WrappedResponse,
  WrappedStats,
} from './types/wrapped'

type RouteState =
  | { kind: 'home' }
  | { kind: 'demo' }
  | { kind: 'create' }
  | { kind: 'wrapped'; slug: string; scan?: boolean; initialScene?: number }

function parseLocation(pathname: string, search = ''): RouteState {
  if (pathname === '/demo') return { kind: 'demo' }
  if (pathname === '/create') return { kind: 'create' }
  const match = pathname.match(/^\/w\/([^/]+)\/?$/)
  if (match) {
    const params = new URLSearchParams(search)
    return {
      kind: 'wrapped',
      slug: decodeURIComponent(match[1]),
      scan: params.get('scan') === '1',
    }
  }
  return { kind: 'home' }
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() =>
    parseLocation(window.location.pathname, window.location.search),
  )
  const [lastFormData, setLastFormData] = useState<WrappedFormInput | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [activeWrapped, setActiveWrapped] = useState<WrappedResponse | null>(null)
  const [isLoadingWrapped, setIsLoadingWrapped] = useState(false)
  const [notFoundSlug, setNotFoundSlug] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted())
  const toastTimerRef = useRef<number | null>(null)

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = setSoundMuted(!prev)
      if (!next) {
        unlockAudio()
        playButtonClick()
      }
      return next
    })
  }, [])

  const [gallery, setGallery] = useState<GalleryItem[]>([])
  const [stats, setStats] = useState<WrappedStats | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 2400)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadCommunityData() {
      try {
        const [galleryRes, statsRes] = await Promise.all([
          fetch('/.netlify/functions/gallery'),
          fetch('/.netlify/functions/stats'),
        ])

        if (!cancelled && galleryRes.ok) {
          const data = (await galleryRes.json()) as { entries?: GalleryItem[] }
          if (Array.isArray(data.entries)) {
            setGallery(data.entries)
          }
        }

        if (!cancelled && statsRes.ok) {
          const data = (await statsRes.json()) as Partial<WrappedStats>
          if (typeof data.total === 'number') {
            setStats({
              total: data.total,
              avgApplications: Number(data.avgApplications ?? 0),
              avgInterviews: Number(data.avgInterviews ?? 0),
            })
          }
        }
      } catch {
        // Hide gallery and stats gracefully on error
      }
    }

    loadCommunityData()
    return () => {
      cancelled = true
    }
  }, [])

  const navigate = useCallback((nextRoute: RouteState) => {
    let targetPath = '/'
    if (nextRoute.kind === 'demo') targetPath = '/demo'
    else if (nextRoute.kind === 'create') targetPath = '/create'
    else if (nextRoute.kind === 'wrapped') {
      targetPath = `/w/${encodeURIComponent(nextRoute.slug)}${
        nextRoute.scan ? '?scan=1' : ''
      }`
    }

    if (window.location.pathname + window.location.search !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
    setRoute(nextRoute)
    setLoadError(null)
    setNotFoundSlug(null)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const fetchWrappedBySlug = useCallback(async (slug: string) => {
    setIsLoadingWrapped(true)
    setLoadError(null)
    setNotFoundSlug(null)

    try {
      const res = await fetch(
        `/.netlify/functions/get-wrapped?slug=${encodeURIComponent(slug)}`,
      )

      if (res.status === 404) {
        setActiveWrapped(null)
        setNotFoundSlug(slug)
        setIsLoadingWrapped(false)
        return
      }

      const json = (await res.json()) as Partial<WrappedResponse> & {
        error?: string
      }

      if (!res.ok || !json.slug || !json.entry || !json.narrative) {
        setActiveWrapped(null)
        setLoadError(
          json.error || 'Could not load this Wrapped right now. Please try again.',
        )
        setIsLoadingWrapped(false)
        return
      }

      setActiveWrapped({
        slug: json.slug,
        entry: json.entry,
        narrative: json.narrative,
      })
      setIsLoadingWrapped(false)
    } catch {
      setActiveWrapped(null)
      setLoadError('Could not load this Wrapped right now. Please try again.')
      setIsLoadingWrapped(false)
    }
  }, [])

  useEffect(() => {
    if (route.kind === 'demo') {
      if (activeWrapped?.slug !== 'demo') {
        void fetchWrappedBySlug('demo')
      }
    } else if (route.kind === 'wrapped') {
      if (activeWrapped?.slug !== route.slug) {
        void fetchWrappedBySlug(route.slug)
      }
    }
  }, [route, activeWrapped?.slug, fetchWrappedBySlug])

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseLocation(window.location.pathname, window.location.search))
      setIsGenerating(false)
      setLoadError(null)
      setNotFoundSlug(null)
    }
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const submitWrapped = async (data: WrappedFormInput) => {
    unlockAudio()
    setLastFormData(data)
    setSubmitError(null)
    setIsGenerating(true)

    try {
      const response = await fetch('/.netlify/functions/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      const json = (await response.json()) as Partial<WrappedResponse> & {
        error?: string
      }

      if (!response.ok || !json.slug || !json.entry || !json.narrative) {
        throw new Error(
          json.error ||
            'Something went wrong while wrapping your year. Please try again.',
        )
      }

      setActiveWrapped({
        slug: json.slug,
        entry: json.entry,
        narrative: json.narrative,
      })
      setIsGenerating(false)
      if (getStoredPhoto()) setPhotoOwner(json.slug)
      playDeckOpenChime()
      navigate({ kind: 'wrapped', slug: json.slug })
    } catch (err) {
      setIsGenerating(false)
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Network error while wrapping your year. Your answers are saved — tap Try again.',
      )
    }
  }

  const handleCopyLink = useCallback(
    async (slug: string) => {
      const fullUrl = `${window.location.origin}/w/${slug}`
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(fullUrl)
        } else {
          const temp = document.createElement('textarea')
          temp.value = fullUrl
          temp.setAttribute('readonly', '')
          temp.style.position = 'fixed'
          temp.style.opacity = '0'
          document.body.appendChild(temp)
          temp.select()
          document.execCommand('copy')
          document.body.removeChild(temp)
        }
        playCopyBlip()
        showToast('Link copied!')
      } catch {
        showToast('Could not copy link. Copy it from the address bar.')
      }
    },
    [showToast],
  )

  const isViewingDeck =
    (route.kind === 'wrapped' && activeWrapped?.slug === route.slug) ||
    (route.kind === 'demo' && activeWrapped?.slug === 'demo')

  if (isViewingDeck && activeWrapped) {
    if (route.kind === 'wrapped' && route.scan) {
      return (
        <>
          <ScanChoice
            entry={activeWrapped.entry}
            narrative={activeWrapped.narrative}
            slug={activeWrapped.slug}
            muted={muted}
            onToggleMute={handleToggleMute}
            onReadEdition={() =>
              navigate({
                kind: 'wrapped',
                slug: activeWrapped.slug,
                scan: false,
                initialScene: 1,
              })
            }
            onPrintOwn={() => navigate({ kind: 'create' })}
            onToast={showToast}
          />
          {toast && (
            <div className="toast" role="status" aria-live="polite">
              {toast}
            </div>
          )}
        </>
      )
    }

    return (
      <>
        <TimesStage
          entry={activeWrapped.entry}
          narrative={activeWrapped.narrative}
          slug={activeWrapped.slug}
          initialScene={
            route.kind === 'wrapped' ? (route.initialScene ?? 0) : 0
          }
          muted={muted}
          onToggleMute={handleToggleMute}
          onClose={() => navigate({ kind: 'home' })}
          onMakeMine={() => navigate({ kind: 'create' })}
          onCopyLink={() => void handleCopyLink(activeWrapped.slug)}
          onToast={showToast}
        />
        {toast && (
          <div className="toast" role="status" aria-live="polite">
            {toast}
          </div>
        )}
      </>
    )
  }

  return (
    <div className="page-shell">
      {route.kind === 'home' ? (
        <main className="landing-full">
          <LandingHero
            stats={stats}
            gallery={gallery}
            muted={muted}
            onToggleMute={handleToggleMute}
            onStartCreate={() => {
              unlockAudio()
              playButtonClick()
              navigate({ kind: 'create' })
            }}
            onOpenSample={() => {
              unlockAudio()
              playButtonClick()
              navigate({ kind: 'wrapped', slug: 'demo' })
            }}
            onOpenWrapped={(slug) => {
              unlockAudio()
              playButtonClick()
              navigate({ kind: 'wrapped', slug })
            }}
          />
        </main>
      ) : (
        <main className="landing">
          {(route.kind === 'wrapped' || route.kind === 'demo') && (
            <section className="status-cinema">
              {isLoadingWrapped ? (
                <>
                  <div className="generating-top-progress" aria-hidden="true">
                    <div className="generating-top-bar" />
                  </div>
                  <span className="mono-label cinema-kicker">
                    ROZGAR WRAPPED 2026
                  </span>
                  <h1 className="status-display-title status-display-bebas">
                    Unwrapping your year
                    <span className="loading-dots" aria-hidden="true">
                      <span>.</span>
                      <span>.</span>
                      <span>.</span>
                    </span>
                  </h1>
                </>
              ) : notFoundSlug ? (
                <>
                  <span className="mono-label cinema-kicker">
                    404 / NOT FOUND
                  </span>
                  <h1 className="status-display-title">
                    That Wrapped isn&rsquo;t here.
                  </h1>
                  <p className="status-copy">
                    This link doesn&rsquo;t match a saved 2026 deck. Head home
                    or wrap your own year in sixty seconds.
                  </p>
                  <div className="frontpage-cta-row status-actions">
                    <button
                      type="button"
                      className="btn-print btn-print-ink"
                      onClick={() => navigate({ kind: 'home' })}
                    >
                      Back to home
                    </button>
                    <button
                      type="button"
                      className="btn-print btn-print-outline"
                      onClick={() => navigate({ kind: 'create' })}
                    >
                      Wrap my year
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className="mono-label cinema-kicker">
                    THE ROZGAR TIMES · 2026
                  </span>
                  <h1 className="status-display-title">
                    Couldn&rsquo;t load this edition.
                  </h1>
                  <p className="status-copy">
                    {loadError || 'Please try again in a moment.'}
                  </p>
                  <div className="frontpage-cta-row status-actions">
                    <button
                      type="button"
                      className="btn-print btn-print-ink"
                      onClick={() =>
                        void fetchWrappedBySlug(
                          route.kind === 'wrapped' ? route.slug : 'demo',
                        )
                      }
                    >
                      Try again
                    </button>
                    <button
                      type="button"
                      className="btn-print btn-print-outline"
                      onClick={() => navigate({ kind: 'home' })}
                    >
                      Back to home
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          {route.kind === 'create' && isGenerating && <GeneratingScreen />}

          {route.kind === 'create' && !isGenerating && (
            <CreateForm
              onBack={() => navigate({ kind: 'home' })}
              onSubmit={submitWrapped}
              initialValues={lastFormData ?? undefined}
              submitError={submitError}
              onRetry={
                lastFormData ? () => submitWrapped(lastFormData) : undefined
              }
            />
          )}
        </main>
      )}

      <footer className="colophon-footer">
        <span className="mono-label colophon-brand">
          COLOPHON &mdash; THE ROZGAR TIMES &middot; 2026
        </span>
        <span className="mono-label colophon-credit">
          Built with Netlify AI Gateway + Database
        </span>
      </footer>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  )
}
