import { useEffect, useState } from 'react'
import CreateForm from './components/CreateForm'
import GeneratingScreen from './components/GeneratingScreen'
import type { WrappedFormInput, WrappedResponse } from './types/wrapped'

type Route = '/' | '/demo' | '/create' | '/deck'

function normalizeRoute(pathname: string): Route {
  if (pathname === '/demo') return '/demo'
  if (pathname === '/create') return '/create'
  return '/'
}

export default function App() {
  const [route, setRoute] = useState<Route>(() =>
    normalizeRoute(window.location.pathname),
  )
  const [lastFormData, setLastFormData] = useState<WrappedFormInput | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [activeWrapped, setActiveWrapped] = useState<WrappedResponse | null>(null)

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname))
      setIsGenerating(false)
    }
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const navigate = (nextRoute: Route, urlPath?: string) => {
    const targetPath = urlPath ?? (nextRoute === '/deck' ? '/create' : nextRoute)
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
    setRoute(nextRoute)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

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
          json.error || 'Something went wrong while wrapping your year. Please try again.',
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

  return (
    <div className="page-shell">
      <main className="landing">
        {route === '/' && (
          <section className="landing-card">
            <h1 className="landing-title">Rozgar Wrapped 2026</h1>
            <p className="landing-pitch">
              Your job hunt year, wrapped: speak your year in Urdu or English
              and get a shareable card deck
            </p>
            <div className="landing-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/demo')}
              >
                See a sample Wrapped
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/create')}
              >
                Make mine
              </button>
            </div>
          </section>
        )}

        {route === '/demo' && (
          <section className="landing-card">
            <span className="route-eyebrow">Sample Wrapped</span>
            <h1 className="landing-title">Sample Card Deck</h1>
            <p className="landing-pitch">
              Coming next: an interactive sample Rozgar Wrapped 2026 deck so you
              can preview the cards before creating your own.
            </p>
            <div className="landing-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/')}
              >
                Back to home
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/create')}
              >
                Make mine
              </button>
            </div>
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

        {route === '/deck' && activeWrapped && (
          <section className="landing-card">
            <span className="route-eyebrow">Your 2026 Persona</span>
            <h1 className="landing-title">{activeWrapped.narrative.persona}</h1>
            <p className="landing-pitch">
              {activeWrapped.narrative.personaLine}
            </p>
            <div className="landing-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/')}
              >
                Back to home
              </button>
            </div>
          </section>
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
