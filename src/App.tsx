import { useEffect, useState } from 'react'
import CreateForm from './components/CreateForm'

type Route = '/' | '/demo' | '/create'

function normalizeRoute(pathname: string): Route {
  if (pathname === '/demo') return '/demo'
  if (pathname === '/create') return '/create'
  return '/'
}

export default function App() {
  const [route, setRoute] = useState<Route>(() =>
    normalizeRoute(window.location.pathname),
  )

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname))
    }
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const navigate = (nextRoute: Route) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute)
    }
    setRoute(nextRoute)
    window.scrollTo({ top: 0, behavior: 'auto' })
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

        {route === '/create' && <CreateForm onBack={() => navigate('/')} />}
      </main>

      <footer className="landing-footer">
        <span className="footer-badge">
          Built with Netlify AI Gateway + Database
        </span>
      </footer>
    </div>
  )
}
