import { useCallback, useEffect, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import CardDeck from './components/CardDeck'
import CreateForm from './components/CreateForm'
import GeneratingScreen from './components/GeneratingScreen'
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
  | { kind: 'wrapped'; slug: string }

function parseLocation(pathname: string): RouteState {
  if (pathname === '/demo') return { kind: 'demo' }
  if (pathname === '/create') return { kind: 'create' }
  const match = pathname.match(/^\/w\/([^/]+)\/?$/)
  if (match) {
    return { kind: 'wrapped', slug: decodeURIComponent(match[1]) }
  }
  return { kind: 'home' }
}

function getFirstName(fullName: string): string {
  const trimmed = fullName.trim()
  if (!trimmed) return 'Job Seeker'
  return trimmed.split(/\s+/)[0]
}

function buildComparisonLine(
  applications: number,
  stats: WrappedStats | null,
): string | null {
  if (!stats || stats.total < 5 || stats.avgApplications <= 0) {
    return null
  }
  const pct = Math.min(
    99,
    Math.max(
      1,
      Math.round((applications / (applications + stats.avgApplications)) * 100),
    ),
  )
  return `You sent more applications than ${pct}% of job seekers here`
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() =>
    parseLocation(window.location.pathname),
  )
  const [lastFormData, setLastFormData] = useState<WrappedFormInput | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [activeWrapped, setActiveWrapped] = useState<WrappedResponse | null>(null)
  const [isLoadingWrapped, setIsLoadingWrapped] = useState(false)
  const [notFoundSlug, setNotFoundSlug] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isDownloading, setIsDownloading] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)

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
      targetPath = `/w/${encodeURIComponent(nextRoute.slug)}`
    }

    if (window.location.pathname !== targetPath) {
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
      setRoute(parseLocation(window.location.pathname))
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
        showToast('Link copied!')
      } catch {
        showToast('Could not copy link. Copy it from the address bar.')
      }
    },
    [showToast],
  )

  const handleDownloadCard = useCallback(
    async (cardNode: HTMLElement | null, slug: string) => {
      if (!cardNode) return
      setIsDownloading(true)
      try {
        const dataUrl = await toPng(cardNode, {
          pixelRatio: 2,
          cacheBust: true,
        })
        const link = document.createElement('a')
        link.download = `rozgar-wrapped-2026-${slug}.png`
        link.href = dataUrl
        link.click()
        showToast('Card downloaded!')
      } catch {
        showToast('Could not export card right now.')
      } finally {
        setIsDownloading(false)
      }
    },
    [showToast],
  )

  const isViewingDeck =
    (route.kind === 'wrapped' && activeWrapped?.slug === route.slug) ||
    (route.kind === 'demo' && activeWrapped?.slug === 'demo')

  if (isViewingDeck && activeWrapped) {
    const comparisonLine = buildComparisonLine(
      activeWrapped.entry.applications,
      stats,
    )
    return (
      <>
        <CardDeck
          entry={activeWrapped.entry}
          narrative={activeWrapped.narrative}
          slug={activeWrapped.slug}
          comparisonLine={comparisonLine}
          onClose={() => navigate({ kind: 'home' })}
          onMakeMine={() => navigate({ kind: 'create' })}
          onCopyLink={() => void handleCopyLink(activeWrapped.slug)}
          onDownloadCard={(node) =>
            void handleDownloadCard(node, activeWrapped.slug)
          }
          isDownloading={isDownloading}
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
      <main className="landing">
        {route.kind === 'home' && (
          <div className="landing-stack">
            <section className="landing-card">
              <h1 className="landing-title">Rozgar Wrapped 2026</h1>
              <p className="landing-pitch">
                Your job hunt year, wrapped: speak your year in Urdu or English
                and get a shareable card deck
              </p>
              {stats && stats.total > 0 && (
                <p className="stats-counter">
                  {stats.total.toLocaleString()} job hunt{' '}
                  {stats.total === 1 ? 'year' : 'years'} wrapped so far
                </p>
              )}
              <div className="landing-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate({ kind: 'wrapped', slug: 'demo' })}
                >
                  See a sample Wrapped
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => navigate({ kind: 'create' })}
                >
                  Make mine
                </button>
              </div>
            </section>

            {gallery.length > 0 && (
              <section
                className="gallery-section"
                aria-label="Community Wrapped gallery"
              >
                <div className="gallery-header">
                  <span className="route-eyebrow">Community 2026</span>
                  <h2 className="gallery-title">Recent Wrapped Decks</h2>
                </div>
                <div className="gallery-grid">
                  {gallery.map((item) => (
                    <a
                      key={item.slug}
                      href={`/w/${item.slug}`}
                      className="gallery-card"
                      onClick={(event) => {
                        event.preventDefault()
                        navigate({ kind: 'wrapped', slug: item.slug })
                      }}
                    >
                      <span className="gallery-persona">{item.persona}</span>
                      <span className="gallery-person">
                        {getFirstName(item.display_name)}
                        {item.role ? ` · ${item.role}` : ''}
                      </span>
                      <span className="gallery-numbers">
                        {item.applications.toLocaleString()} apps ·{' '}
                        {item.interviews.toLocaleString()} interviews
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {(route.kind === 'wrapped' || route.kind === 'demo') && (
          <section className="landing-card">
            {isLoadingWrapped ? (
              <>
                <div className="generating-spinner" aria-hidden="true" />
                <span className="route-eyebrow">Rozgar Wrapped 2026</span>
                <h1 className="landing-title">Opening Wrapped…</h1>
                <p className="landing-pitch">Fetching your card deck.</p>
              </>
            ) : notFoundSlug ? (
              <>
                <span className="route-eyebrow">Not Found</span>
                <h1 className="landing-title">We couldn&rsquo;t find that Wrapped</h1>
                <p className="landing-pitch">
                  This share link doesn&rsquo;t match a saved 2026 deck. You can
                  head home or make your own in under a minute.
                </p>
                <div className="landing-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => navigate({ kind: 'home' })}
                  >
                    Back to home
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => navigate({ kind: 'create' })}
                  >
                    Make mine
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="route-eyebrow">Rozgar Wrapped 2026</span>
                <h1 className="landing-title">Couldn&rsquo;t load this deck</h1>
                <p className="landing-pitch">
                  {loadError || 'Please try again in a moment.'}
                </p>
                <div className="landing-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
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
                    className="btn btn-secondary"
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
            onRetry={lastFormData ? () => submitWrapped(lastFormData) : undefined}
          />
        )}
      </main>

      <footer className="landing-footer">
        <span className="footer-badge">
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
