import { useCallback, useEffect, useRef, useState } from 'react'
import CreateForm from './components/CreateForm'
import LandingHero from './components/LandingHero'
import ScanChoice from './components/times/ScanChoice'
import TimesStage from './components/times/TimesStage'
import { DEMO_EDITION } from './data/demoEdition'
import { getStoredPhoto, setPhotoOwner } from './utils/halftone'
import {
  isSoundMuted,
  playButtonClick,
  playCopyBlip,
  playDeckOpenChime,
  playSoftPianoConfirm,
  setSoundMuted,
  unlockAudio,
} from './utils/sound'
import type {
  GalleryItem,
  PressStageEvent,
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
  const [pressStages, setPressStages] = useState<PressStageEvent[]>([])
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [activeWrapped, setActiveWrapped] = useState<WrappedResponse | null>(
    () => {
      const initial = parseLocation(
        window.location.pathname,
        window.location.search,
      )
      if (
        initial.kind === 'demo' ||
        (initial.kind === 'wrapped' && initial.slug.toLowerCase() === 'demo')
      ) {
        return DEMO_EDITION
      }
      return null
    },
  )
  const [isLoadingWrapped, setIsLoadingWrapped] = useState(false)
  const [loadingPhase, setLoadingPhase] = useState(0)
  const [notFoundSlug, setNotFoundSlug] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted())
  const toastTimerRef = useRef<number | null>(null)

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = setSoundMuted(!prev)
      if (!next) {
        void playSoftPianoConfirm()
      }
      return next
    })
  }, [])

  const [gallery, setGallery] = useState<GalleryItem[]>([])
  const [galleryStatus, setGalleryStatus] = useState<
    'loading' | 'ready' | 'error'
  >('loading')
  const [stats, setStats] = useState<WrappedStats | null>(null)
  const [statsStatus, setStatsStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  )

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

  const loadCommunityData = useCallback(async () => {
    setGalleryStatus('loading')
    setStatsStatus('loading')

    const [galleryOutcome, statsOutcome] = await Promise.allSettled([
      fetch('/.netlify/functions/gallery'),
      fetch('/.netlify/functions/stats'),
    ])

    if (galleryOutcome.status === 'fulfilled' && galleryOutcome.value.ok) {
      try {
        const data = (await galleryOutcome.value.json()) as {
          entries?: GalleryItem[]
        }
        if (Array.isArray(data.entries)) {
          setGallery(data.entries)
          setGalleryStatus('ready')
        } else {
          setGalleryStatus('error')
        }
      } catch {
        setGalleryStatus('error')
      }
    } else {
      setGalleryStatus('error')
    }

    if (statsOutcome.status === 'fulfilled' && statsOutcome.value.ok) {
      try {
        const data = (await statsOutcome.value.json()) as Partial<WrappedStats>
        if (typeof data.total === 'number') {
          setStats({
            total: data.total,
            totalApplications: Number(data.totalApplications ?? 0),
            avgApplications: Number(data.avgApplications ?? 0),
            avgInterviews: Number(data.avgInterviews ?? 0),
          })
          setStatsStatus('ready')
        } else {
          setStatsStatus('error')
        }
      } catch {
        setStatsStatus('error')
      }
    } else {
      setStatsStatus('error')
    }
  }, [])

  useEffect(() => {
    void loadCommunityData()
  }, [loadCommunityData])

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

  useEffect(() => {
    if (!isLoadingWrapped) {
      setLoadingPhase(0)
      return
    }
    const id = window.setInterval(() => {
      setLoadingPhase((p) => (p + 1) % 3)
    }, 950)
    return () => window.clearInterval(id)
  }, [isLoadingWrapped])

  const fetchWrappedBySlug = useCallback(async (slug: string) => {
    setIsLoadingWrapped(true)
    setLoadingPhase(0)
    setLoadError(null)
    setNotFoundSlug(null)

    const attempt = async (): Promise<
      | { status: 'ok'; data: WrappedResponse }
      | { status: 'not_found' }
      | { status: 'error'; message: string }
    > => {
      try {
        const res = await fetch(
          `/.netlify/functions/get-wrapped?slug=${encodeURIComponent(slug)}`,
        )

        if (res.status === 404) {
          return { status: 'not_found' }
        }

        const json = (await res.json()) as Partial<WrappedResponse> & {
          error?: string
        }

        if (!res.ok || !json.slug || !json.entry || !json.narrative) {
          return {
            status: 'error',
            message:
              json.error ||
              'The archive press did not answer after retrying. Please try again shortly.',
          }
        }

        return {
          status: 'ok',
          data: {
            slug: json.slug,
            entry: json.entry,
            narrative: json.narrative,
            editionNumber: json.editionNumber ?? null,
            archiveTotal: json.archiveTotal ?? null,
            archivePercentile: json.archivePercentile ?? null,
          },
        }
      } catch {
        return {
          status: 'error',
          message:
            'The archive press could not be reached after retrying. Check your connection and try again.',
        }
      }
    }

    let outcome = await attempt()
    // One quiet automatic retry before showing an honest failure state
    if (outcome.status === 'error') {
      setLoadingPhase(2)
      await new Promise((r) => window.setTimeout(r, 850))
      outcome = await attempt()
    }

    if (outcome.status === 'ok') {
      setActiveWrapped(outcome.data)
      setIsLoadingWrapped(false)
      return
    }
    if (outcome.status === 'not_found') {
      setActiveWrapped(null)
      setNotFoundSlug(slug)
      setIsLoadingWrapped(false)
      return
    }
    setActiveWrapped(null)
    setLoadError(outcome.message)
    setIsLoadingWrapped(false)
  }, [])

  useEffect(() => {
    if (
      route.kind === 'demo' ||
      (route.kind === 'wrapped' && route.slug.toLowerCase() === 'demo')
    ) {
      if (activeWrapped?.slug !== 'demo') {
        setActiveWrapped(DEMO_EDITION)
      }
      setIsLoadingWrapped(false)
      setLoadError(null)
      setNotFoundSlug(null)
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
    setPressStages([])
    setIsGenerating(true)

    try {
      const response = await fetch('/.netlify/functions/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      if (!response.ok) {
        const errJson = (await response.json().catch(() => ({}))) as {
          error?: string
        }
        throw new Error(
          errJson.error ||
            'Something went wrong while printing your edition. Please try again.',
        )
      }

      let finalResult: WrappedResponse | null = null
      let streamError: string | null = null

      const processLine = (line: string) => {
        const trimmed = line.trim()
        if (!trimmed) return
        const evt = JSON.parse(trimmed) as {
          type?: string
          stage?: PressStageEvent['stage']
          label?: string
          detail?: string
          slug?: string
          entry?: WrappedResponse['entry']
          narrative?: WrappedResponse['narrative']
          usedFallback?: boolean
          editionNumber?: number | null
          archiveTotal?: number | null
          archivePercentile?: number | null
          deleteToken?: string
          error?: string
        }

        if (evt.type === 'stage' && evt.stage && evt.label) {
          setPressStages((prev) => [
            ...prev,
            { stage: evt.stage!, label: evt.label!, detail: evt.detail },
          ])
        } else if (
          evt.type === 'result' &&
          evt.slug &&
          evt.entry &&
          evt.narrative
        ) {
          finalResult = {
            slug: evt.slug,
            entry: evt.entry,
            narrative: evt.narrative,
            usedFallback: Boolean(evt.usedFallback),
            editionNumber: evt.editionNumber ?? null,
            archiveTotal: evt.archiveTotal ?? null,
            archivePercentile: evt.archivePercentile ?? null,
            deleteToken: evt.deleteToken,
          }
        } else if (evt.type === 'error') {
          streamError =
            evt.error || 'Could not print your edition right now. Please try again.'
        } else if (evt.slug && evt.entry && evt.narrative) {
          finalResult = {
            slug: evt.slug,
            entry: evt.entry,
            narrative: evt.narrative,
            usedFallback: Boolean(evt.usedFallback),
            editionNumber: evt.editionNumber ?? null,
            archiveTotal: evt.archiveTotal ?? null,
            archivePercentile: evt.archivePercentile ?? null,
            deleteToken: evt.deleteToken,
          }
        }
      }

      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            processLine(line)
          }
        }
        buffer += decoder.decode()
        if (buffer.trim()) {
          processLine(buffer)
        }
      } else {
        const text = await response.text()
        for (const line of text.split('\n')) {
          processLine(line)
        }
      }

      if (streamError) {
        throw new Error(streamError)
      }

      if (!finalResult) {
        throw new Error(
          'Press stream ended before your edition arrived. Please try again.',
        )
      }

      const resolved: WrappedResponse = finalResult
      if (resolved.deleteToken) {
        try {
          window.localStorage.setItem(
            `rozgar_owner_${resolved.slug}`,
            resolved.deleteToken,
          )
        } catch {
          // Ignore localStorage quota/privacy errors
        }
      }
      setActiveWrapped(resolved)
      setIsGenerating(false)
      if (getStoredPhoto()) setPhotoOwner(resolved.slug)
      void loadCommunityData()
      playDeckOpenChime()
      navigate({ kind: 'wrapped', slug: resolved.slug })
    } catch (err) {
      setIsGenerating(false)
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Network error while printing your edition. Your letter is preserved — tap Try again.',
      )
    }
  }

  const handleDeleteEdition = useCallback(
    async (slug: string): Promise<boolean> => {
      let token = ''
      try {
        token = window.localStorage.getItem(`rozgar_owner_${slug}`) ?? ''
      } catch {
        token = ''
      }
      if (!token) {
        showToast('Owner key not found on this browser.')
        return false
      }
      try {
        const res = await fetch('/.netlify/functions/delete-wrapped', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, token }),
        })
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            error?: string
          }
          showToast(data.error || 'Could not delete edition.')
          return false
        }
        try {
          window.localStorage.removeItem(`rozgar_owner_${slug}`)
        } catch {
          // Ignore storage errors
        }
        setActiveWrapped(null)
        void loadCommunityData()
        showToast('Edition deleted from the archive.')
        navigate({ kind: 'home' })
        return true
      } catch {
        showToast('Network error while deleting edition.')
        return false
      }
    },
    [loadCommunityData, navigate, showToast],
  )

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
            editionNumber={activeWrapped.editionNumber ?? null}
            archiveTotal={activeWrapped.archiveTotal ?? null}
            archivePercentile={activeWrapped.archivePercentile ?? null}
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
          editionNumber={activeWrapped.editionNumber ?? null}
          archiveTotal={activeWrapped.archiveTotal ?? null}
          archivePercentile={activeWrapped.archivePercentile ?? null}
          usedFallback={Boolean(activeWrapped.usedFallback)}
          initialScene={
            route.kind === 'wrapped' ? (route.initialScene ?? 0) : 0
          }
          muted={muted}
          onToggleMute={handleToggleMute}
          onClose={() => navigate({ kind: 'home' })}
          onMakeMine={() => navigate({ kind: 'create' })}
          onCopyLink={() => void handleCopyLink(activeWrapped.slug)}
          onDeleteEdition={() => handleDeleteEdition(activeWrapped.slug)}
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
            statsStatus={statsStatus}
            gallery={gallery}
            galleryStatus={galleryStatus}
            onRetryArchive={() => void loadCommunityData()}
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
                    THE ROZGAR TIMES · PRESS ROOM
                  </span>
                  <h1 className="status-display-title status-display-bebas">
                    {
                      [
                        'Unwrapping your edition',
                        'Setting type',
                        'Pressing pages',
                      ][loadingPhase]
                    }
                    <span className="loading-dots" aria-hidden="true">
                      <span>.</span>
                      <span>.</span>
                      <span>.</span>
                    </span>
                  </h1>
                  <p className="status-copy">
                    Pulling your archived broadsheet from Netlify Database.
                  </p>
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
                    THE ROZGAR TIMES · ARCHIVE DESK
                  </span>
                  <h1 className="status-display-title">
                    Press desk unreachable.
                  </h1>
                  <p className="status-copy">
                    {loadError ||
                      'We retried once and the archive press did not answer.'}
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

          {route.kind === 'create' && (
            <CreateForm
              onBack={() => navigate({ kind: 'home' })}
              onSubmit={submitWrapped}
              initialValues={lastFormData ?? undefined}
              isGenerating={isGenerating}
              pressStages={pressStages}
              submitError={submitError}
              onRetry={
                lastFormData ? () => submitWrapped(lastFormData) : undefined
              }
            />
          )}
        </main>
      )}

      {route.kind !== 'home' && (
        <footer className="colophon-footer">
          <span className="mono-label colophon-brand">
            COLOPHON &mdash; THE ROZGAR TIMES &middot; 2026
          </span>
          <span className="mono-label colophon-credit">
            Built with Netlify AI Gateway + Database
          </span>
        </footer>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  )
}
