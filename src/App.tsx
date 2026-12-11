import { useCallback, useEffect, useState } from 'react'
import CardDeck from './components/CardDeck'
import CreateForm from './components/CreateForm'
import GeneratingScreen from './components/GeneratingScreen'
import type {
  GalleryItem,
  WrappedFormInput,
  WrappedResponse,
  WrappedStats,
} from './types/wrapped'

type Route = '/' | '/demo' | '/create' | '/deck'

function normalizeRoute(pathname: string): Route {
  if (pathname === '/demo') return '/demo'
  if (pathname === '/create') return '/create'
  return '/'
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
  const [route, setRoute] = useState<Route>(() =>
    normalizeRoute(window.location.pathname),
  )
  const [lastFormData, setLastFormData] = useState<WrappedFormInput | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [activeWrapped, setActiveWrapped] = useState<WrappedResponse | null>(null)
  const [isLoadingWrapped, setIsLoadingWrapped] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [gallery, setGallery] = useState<GalleryItem[]>([])
  const [stats, setStats] = useState<WrappedStats | null>(null)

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

  const navigate = useCallback((nextRoute: Route, urlPath?: string) => {
    const targetPath = urlPath ?? (nextRoute === '/deck' ? '/create' : nextRoute)
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
    setRoute(nextRoute)
    setLoadError(null)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const openWrappedBySlug = useCallback(
    async (slug: string, pushUrl = true) => {
      setIsLoadingWrapped(true)
      setLoadError(null)
      try {
        const res = await fetch(
          `/.netlify/functions/get-wrapped?slug=${encodeURIComponent(slug)}`,
        )
        const json = (await res.json()) as Partial<WrappedResponse> & {
          error?: string
        }

        if (!res.ok || !json.slug || !json.entry || !json.narrative) {
          setLoadError(json.error || 'Wrapped not found.')
          setIsLoadingWrapped(false)
          return
        }

        setActiveWrapped({
          slug: json.slug,
          entry: json.entry,
          narrative: json.narrative,
        })
        setIsLoadingWrapped(false)
        if (pushUrl) {
          navigate('/deck', `/w/${json.slug}`)
        } else {
          setRoute('/deck')
        }
      } catch {
        setLoadError('Could not load this Wrapped right now. Please try again.')
        setIsLoadingWrapped(false)
      }
    },
    [navigate],
  )

  useEffect(() => {
    if (route === '/demo') {
      void openWrappedBySlug('demo', false)
    }
  }, [route, openWrappedBySlug])

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname))
      setIsGenerating(false)
      setLoadError(null)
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
      navigate('/deck', `/w/${json.slug}`)
    } catch (err) {
      setIsGenerating(false)
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Network error while wrapping your year. Your answers are saved — tap Try again.',
      )
    }
  }

  if (route === '/deck' && activeWrapped) {
    const comparisonLine = buildComparisonLine(
      activeWrapped.entry.applications,
      stats,
    )
    return (
      <CardDeck
        entry={activeWrapped.entry}
        narrative={activeWrapped.narrative}
        slug={activeWrapped.slug}
        comparisonLine={comparisonLine}
        onClose={() => navigate('/')}
        onMakeMine={() => navigate('/create')}
      />
    )
  }

  return (
    <div className="page-shell">
      <main className="landing">
        {route === '/' && (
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
                  onClick={() => openWrappedBySlug('demo')}
                  disabled={isLoadingWrapped}
                >
                  {isLoadingWrapped ? 'Loading sample…' : 'See a sample Wrapped'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => navigate('/create')}
                >
                  Make mine
                </button>
              </div>
              {loadError && (
                <p className="field-error" role="alert">
                  {loadError}
                </p>
              )}
            </section>

            {gallery.length > 0 && (
              <section className="gallery-section" aria-label="Community Wrapped gallery">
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
                        void openWrappedBySlug(item.slug)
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

        {route === '/demo' && (
          <section className="landing-card">
            <span className="route-eyebrow">Sample Wrapped</span>
            <h1 className="landing-title">
              {isLoadingWrapped ? 'Opening sample deck…' : 'Sample Wrapped'}
            </h1>
            {loadError ? (
              <>
                <p className="landing-pitch">{loadError}</p>
                <div className="landing-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openWrappedBySlug('demo')}
                  >
                    Try again
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => navigate('/')}
                  >
                    Back to home
                  </button>
                </div>
              </>
            ) : (
              <p className="landing-pitch">
                Loading Ayesha&rsquo;s 2026 Rozgar Wrapped…
              </p>
            )}
          </section>
        )}

        {route === '/create' && isGenerating && <GeneratingScreen />}

        {route === '/create' && !isGenerating && (
          <CreateForm
            onBack={() => navigate('/')}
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
    </div>
  )
}
