import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  JobClassifiedsResponse,
  WrappedEntry,
  WrappedNarrative,
} from '../../types/wrapped'
import {
  playButtonClick,
  playPaperWhoosh,
  playPenScratch,
  playStampThud,
  startContinuousPenScratch,
  unlockAudio,
} from '../../utils/sound'
import NewspaperPage, { type ChartRevealStage } from './NewspaperPage'
import { L, PAGE_W, SECTIONS, buildModel, gridCell } from './layout'
import { exportFrontPagePng } from '../../utils/exportFrontPage'
import { exportCareerReportPng } from '../../utils/exportCareerReport'
import { exportScenePagePng } from '../../utils/exportScenePage'
import { DEMO_SAMPLE_JOBS } from '../../data/demoEdition'
import { resolveCareerReport } from '../../utils/careerAnalytics'
import {
  ApplicationAutopsyPage,
  CareerPrescriptionPage,
  CareerReportPrintSheet,
  CareerXrayPage,
  ParallelUniversePage,
} from './CareerIntelPages'

function formatShortDate(raw?: string): string | null {
  if (!raw) return null
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const SCENE_TILTS = [0, -1.4, 1.2, -1, 1.4, -0.8, 0.6, 0, 0] as const

export interface TimesStageProps {
  entry: WrappedEntry
  narrative: WrappedNarrative
  slug: string
  editionNumber?: number | null
  archiveTotal?: number | null
  archivePercentile?: number | null
  usedFallback?: boolean
  muted: boolean
  onToggleMute: () => void
  onClose: () => void
  onMakeMine?: () => void
  onCopyLink?: () => void
  onDeleteEdition?: () => Promise<boolean>
  onToast?: (message: string) => void
  initialScene?: number
}

function createSvgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v))
  }
  return el
}

function handLoop(x: number, y: number, rx: number, ry: number): string {
  return `M${x - rx} ${y}C${x - rx} ${y - ry * 1.4} ${x + rx} ${y - ry * 1.3} ${x + rx} ${y}S${x - rx * 0.8} ${y + ry * 1.35} ${x - rx - 8} ${y - 18}`
}

export default function TimesStage({
  entry,
  narrative,
  slug,
  editionNumber = null,
  archiveTotal = null,
  archivePercentile = null,
  usedFallback = false,
  muted,
  onToggleMute,
  onClose,
  onMakeMine,
  onCopyLink,
  onDeleteEdition,
  onToast,
  initialScene = 0,
}: TimesStageProps) {
  const model = useMemo(
    () => buildModel(entry, narrative, slug, { editionNumber, usedFallback }),
    [entry, narrative, slug, editionNumber, usedFallback],
  )
  const careerReport = useMemo(
    () => resolveCareerReport(entry, narrative),
    [entry, narrative],
  )
  const activeScenes = useMemo(
    () =>
      model.monthly
        ? [0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 8]
        : [0, 1, 2, 5, 6, 7, 10, 11, 12, 13, 8],
    [model.monthly],
  )
  const totalScenes = activeScenes.length
  const isDemo = slug === 'demo'
  const editionBadge =
    isDemo
      ? 'Sample edition'
      : editionNumber
        ? `Edition No. ${editionNumber}`
        : null
  const archiveStanding =
    isDemo
      ? null
      : archiveTotal !== null &&
          archiveTotal >= 10 &&
          archivePercentile !== null
        ? `More applications than ${archivePercentile}% of editions in the archive.`
        : editionNumber && archiveTotal && archiveTotal > 0
          ? `Edition No. ${editionNumber} of ${archiveTotal} in the archive so far.`
          : null
  const isHired = entry.offers > 0
  const stampText = isHired ? 'OFFER LANDED' : 'AVAILABLE FOR HIRE'
  const endStampShort = isHired ? 'OFFER LANDED' : 'WANTED'
  const endHeadline = isHired ? 'Offer secured.' : 'Available for hire.'
  const adLine1 = isHired ? 'OFFER SECURED IN 2026' : 'WANTED: an employer'
  const adLine2 = isHired
    ? 'Persistence paid off.'
    : 'ready to take a chance.'
  const adLine3 = isHired
    ? `Onward, ${model.firstName}.`
    : `Apply to ${model.firstName}.`

  // Chronological order for the two highlighted months (Jan -> Dec)
  const chronologicalMonths = useMemo(() => {
    const first = {
      idx: model.hardest,
      fallback: SECTIONS.hardest,
      note: 'kept going.',
    }
    const second = {
      idx: model.best,
      fallback: SECTIONS.peak,
      note: 'the good one!',
    }
    if (
      first.idx !== null &&
      second.idx !== null &&
      second.idx < first.idx
    ) {
      return [second, first] as const
    }
    return [first, second] as const
  }, [model.best, model.hardest])

  const colophonText = usedFallback
    ? 'House style copy applied (AI Gateway fallback). Archived in Netlify Database.'
    : 'Persona and letter generated via Netlify AI Gateway (gpt-5.4-mini). Archived in Netlify Database.'

  const mainRef = useRef<HTMLElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const printSvgRef = useRef<SVGSVGElement | null>(null)
  const inkRef = useRef<SVGGElement | null>(null)
  const penRef = useRef<SVGGElement | null>(null)
  const penBodyRef = useRef<SVGGElement | null>(null)
  const penShadeRef = useRef<SVGPathElement | null>(null)
  const qrRef = useRef<HTMLDivElement | null>(null)
  const planeAnimRef = useRef<Animation | null>(null)

  const runRef = useRef(0)
  const sceneRef = useRef(0)
  const playingRef = useRef(false)
  const camRef = useRef<[number, number, number]>([600, 800, 1300])
  const lastPenRef = useRef<[number, number]>([1500, 200])

  const [sceneIndex, setSceneIndex] = useState(0)
  const [chartStage, setChartStage] = useState<ChartRevealStage>('idle')
  const [isPlaying, setIsPlaying] = useState(false)
  const [activeIntelScene, setActiveIntelScene] = useState<number | null>(null)
  const [showContact, setShowContact] = useState(false)
  const [qrRendered, setQrRendered] = useState(false)
  const [printQrUrl, setPrintQrUrl] = useState('')
  const [isDownloading, setIsDownloading] = useState(false)
  const [isDownloadingReport, setIsDownloadingReport] = useState(false)
  const [isDownloadingPage, setIsDownloadingPage] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [jobs, setJobs] = useState<JobClassifiedsResponse | null>(null)
  const hasOwnerToken = useMemo(() => {
    if (isDemo || typeof window === 'undefined') return false
    try {
      return Boolean(window.localStorage.getItem(`rozgar_owner_${slug}`))
    } catch {
      return false
    }
  }, [isDemo, slug])

  const isLocalDev =
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location.hostname)
  const canonicalOrigin =
    typeof window !== 'undefined' && !isLocalDev
      ? window.location.origin
      : 'https://rozgar-wrapped.netlify.app'
  const shareUrl = `${canonicalOrigin}/w/${slug}`
  const scanUrl = `${shareUrl}?scan=1`

  const handleDownloadFrontPage = useCallback(async () => {
    unlockAudio()
    playButtonClick()
    setIsDownloading(true)
    try {
      const { usedFallbackFonts } = await exportFrontPagePng(
        printSvgRef.current ?? svgRef.current,
        model,
        `${shareUrl}?scan=1`,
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
  }, [model, onToast, shareUrl])

  const handleDownloadThisPage = useCallback(async () => {
    if (isDownloadingPage) return
    unlockAudio()
    playButtonClick()
    setIsDownloadingPage(true)
    try {
      const currentSceneId = showContact
        ? 8
        : (activeScenes[sceneIndex] ?? 0)
      await exportScenePagePng({
        sceneId: currentSceneId,
        sceneNumber: sceneIndex + 1,
        totalScenes,
        entry,
        narrative,
        report: careerReport,
        slug,
        editionBadge,
        scanUrl,
        qrDataUrl: printQrUrl,
        colophonText,
        usedFallback,
      })
      onToast?.(`Page ${sceneIndex + 1} saved as PNG.`)
    } catch {
      onToast?.('Could not export this page right now.')
    } finally {
      setIsDownloadingPage(false)
    }
  }, [
    activeScenes,
    careerReport,
    colophonText,
    editionBadge,
    entry,
    isDownloadingPage,
    narrative,
    onToast,
    printQrUrl,
    scanUrl,
    sceneIndex,
    showContact,
    slug,
    totalScenes,
    usedFallback,
  ])

  const handlePrint = useCallback(() => {
    unlockAudio()
    playButtonClick()
    document.body.classList.remove('printing-career-report')
    window.print()
  }, [])

  const handlePrintCareerReport = useCallback(() => {
    unlockAudio()
    playButtonClick()
    document.body.classList.add('printing-career-report')
    const cleanup = () => {
      document.body.classList.remove('printing-career-report')
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    window.setTimeout(cleanup, 4000)
    window.print()
  }, [])

  const handleDownloadCareerReport = useCallback(async () => {
    if (isDownloadingReport) return
    unlockAudio()
    playButtonClick()
    setIsDownloadingReport(true)
    try {
      await exportCareerReportPng({
        entry,
        report: careerReport,
        slug,
        editionBadge,
        scanUrl,
        qrDataUrl: printQrUrl,
        colophonText,
        usedFallback,
      })
      onToast?.('Career report saved as PNG.')
    } catch {
      onToast?.('Could not export the career report right now.')
    } finally {
      setIsDownloadingReport(false)
    }
  }, [
    careerReport,
    colophonText,
    editionBadge,
    entry,
    isDownloadingReport,
    onToast,
    printQrUrl,
    scanUrl,
    slug,
    usedFallback,
  ])

  const isReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const applyView = useCallback(() => {
    const svg = svgRef.current
    if (!svg) return
    const cw = Math.max(1, svg.clientWidth)
    const ch = Math.max(1, svg.clientHeight)
    const ratio = ch / cw
    const [cx, cy, w] = camRef.current
    svg.setAttribute('viewBox', `${cx - w / 2} ${cy - (w * ratio) / 2} ${w} ${w * ratio}`)
  }, [])

  const tween = useCallback(
    (ms: number, onFrame: (k: number) => void, runId: number): Promise<boolean> =>
      new Promise((resolve) => {
        const reduced = isReducedMotion()
        if (reduced || ms <= 0) {
          if (runId !== runRef.current) {
            resolve(false)
            return
          }
          onFrame(1)
          resolve(true)
          return
        }
        const t0 = performance.now()
        const step = (now: number) => {
          if (runId !== runRef.current) {
            resolve(false)
            return
          }
          const k = Math.min(1, Math.max(0, (now - t0) / ms))
          onFrame(k)
          if (k < 1) {
            requestAnimationFrame(step)
          } else {
            resolve(true)
          }
        }
        requestAnimationFrame(step)
      }),
    [],
  )

  const setPen = useCallback(
    (x: number, y: number, opacity = 1, lift = 0) => {
      const penEl = penRef.current
      const bodyEl = penBodyRef.current
      const shadeEl = penShadeRef.current
      if (!penEl || !bodyEl || !shadeEl) return
      lastPenRef.current = [x, y]
      const scale = Math.min(1.2, camRef.current[2] / 900)
      const tilt = 38 + Math.sin(x / 70) * 5 + lift / 12
      penEl.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`)
      penEl.setAttribute('opacity', String(opacity))
      bodyEl.setAttribute('transform', `translate(0 ${-lift}) rotate(${tilt})`)
      shadeEl.setAttribute(
        'transform',
        `translate(${lift * 1.4} ${lift * 0.3})`,
      )
    },
    [],
  )

  const fly = useCallback(
    async (
      x: number,
      y: number,
      w: number,
      h: number,
      runId: number,
      ms = 1700,
      tiltDeg = 0,
    ): Promise<boolean> => {
      const svg = svgRef.current
      if (!svg) return false
      const cw = Math.max(1, svg.clientWidth)
      const ch = Math.max(1, svg.clientHeight)
      const ratio = ch / cw
      const targetW = Math.max(w, h / ratio)
      const start = [...camRef.current] as [number, number, number]
      const end: [number, number, number] = [x, y, targetW]

      if (!isReducedMotion()) {
        playPaperWhoosh()
        svg.style.transform = `rotate(${tiltDeg}deg) scale(1.06)`
      } else {
        svg.style.transform = 'none'
      }

      const ok = await tween(
        ms,
        (k) => {
          const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2
          camRef.current = [
            start[0] + (end[0] - start[0]) * e,
            start[1] + (end[1] - start[1]) * e,
            start[2] + (end[2] - start[2]) * e,
          ]
          applyView()
        },
        runId,
      )
      if (ok && svgRef.current && !isReducedMotion()) {
        svgRef.current.style.transform = `rotate(${tiltDeg}deg) scale(1)`
      }
      return ok
    },
    [applyView, tween],
  )

  const glidePen = useCallback(
    async (x: number, y: number, runId: number): Promise<boolean> => {
      const [ax, ay] = lastPenRef.current
      if (isReducedMotion()) {
        setPen(x, y, 1, 0)
        return runId === runRef.current
      }
      return tween(
        680,
        (k) => {
          const e = k * k * (3 - 2 * k)
          setPen(ax + (x - ax) * e, ay + (y - ay) * e, 1, Math.sin(Math.PI * k) * 110)
        },
        runId,
      )
    },
    [setPen, tween],
  )

  const inkDrop = useCallback((x: number, y: number) => {
    const ink = inkRef.current
    if (!ink) return
    const specs: Array<[number, number, number]> = [
      [0, 0, 5],
      [9, 6, 2],
      [-7, 9, 1.5],
    ]
    for (const [dx, dy, r] of specs) {
      ink.appendChild(
        createSvgEl('circle', { cx: x + dx, cy: y + dy, r, fill: '#0a0a0a' }),
      )
    }
  }, [])

  const drawStroke = useCallback(
    async (d: string, runId: number): Promise<boolean> => {
      const ink = inkRef.current
      if (!ink) return false
      const p = createSvgEl('path', {
        d,
        fill: 'none',
        stroke: '#0a0a0a',
        'stroke-width': 5,
        'stroke-linecap': 'round',
      })
      ink.appendChild(p)
      const len = p.getTotalLength()
      const startPt = p.getPointAtLength(0)

      if (isReducedMotion()) {
        inkDrop(startPt.x, startPt.y)
        const endPt = p.getPointAtLength(len)
        setPen(endPt.x, endPt.y, 1, 0)
        return runId === runRef.current
      }

      p.style.strokeDasharray = String(len)
      p.style.strokeDashoffset = String(len)

      if (!(await glidePen(startPt.x, startPt.y, runId))) return false
      inkDrop(startPt.x, startPt.y)

      const strokeAudio = startContinuousPenScratch()
      let prevX = startPt.x
      let prevY = startPt.y
      let prevTime = performance.now()
      const avgSpeed = Math.max(0.25, len / 1100) // SVG px per ms

      try {
        return await tween(
          1100,
          (k) => {
            p.style.strokeDashoffset = String(len * (1 - k))
            const q = p.getPointAtLength(len * k)
            setPen(q.x, q.y, 1, 0)
            const now = performance.now()
            const dt = Math.max(4, now - prevTime)
            const instSpeed = Math.hypot(q.x - prevX, q.y - prevY) / dt
            // Ease-in/out edge taper so stroke starts and finishes smoothly
            const edgeFade = Math.min(1, k * 10, (1 - k) * 10)
            const normalized = Math.min(1, (instSpeed / (avgSpeed * 1.45)) * edgeFade)
            strokeAudio?.setSpeed(normalized)
            prevX = q.x
            prevY = q.y
            prevTime = now
          },
          runId,
        )
      } finally {
        strokeAudio?.stop()
      }
    },
    [glidePen, inkDrop, setPen, tween],
  )

  const writeHand = useCallback(
    async (
      x: number,
      y: number,
      text: string,
      runId: number,
      fontSize = 58,
    ): Promise<boolean> => {
      const ink = inkRef.current
      if (!ink) return false
      const t = createSvgEl('text', {
        x,
        y,
        'font-size': fontSize,
        'font-family': "'Reenie Beanie', cursive",
        'font-weight': 400,
        fill: '#0a0a0a',
      })
      t.textContent = text
      ink.appendChild(t)

      const width = Math.max(40, t.getComputedTextLength())
      if (isReducedMotion()) {
        setPen(x + width, y - 10, 1, 0)
        return runId === runRef.current
      }

      const cid = `clip-${Math.random().toString(36).slice(2)}`
      const clip = createSvgEl('clipPath', { id: cid })
      const rect = createSvgEl('rect', {
        x: x - 4,
        y: y - fontSize,
        width: 0,
        height: fontSize * 1.5,
      })
      clip.appendChild(rect)
      ink.appendChild(clip)
      t.setAttribute('clip-path', `url(#${cid})`)

      if (!(await glidePen(x, y - 10, runId))) return false
      playPenScratch(1.5)

      return tween(
        1500,
        (k) => {
          rect.setAttribute('width', String(width * k + 8))
          setPen(
            x + width * k,
            y - 10 + Math.sin(k * text.length * 7) * 10,
            1,
            0,
          )
        },
        runId,
      )
    },
    [glidePen, setPen, tween],
  )

  const annotateMonth = useCallback(
    async (
      monthIdx: number | null,
      fallbackRect: { x: number; y: number; w: number; h: number },
      note: string,
      runId: number,
      tiltDeg: number,
    ): Promise<boolean> => {
      if (model.monthly && monthIdx !== null) {
        const c = gridCell(monthIdx)
        if (
          !(await fly(
            c.x + c.w / 2,
            c.y + c.h / 2,
            540,
            440,
            runId,
            1700,
            tiltDeg,
          ))
        )
          return false
        if (!(await drawStroke(handLoop(c.x + 135, c.y + 205, 115, 24), runId)))
          return false
        return writeHand(c.x + 28, c.y + 178, note, runId, 54)
      }

      const r = fallbackRect
      if (
        !(await fly(
          r.x + r.w / 2,
          r.y + r.h / 2,
          540,
          440,
          runId,
          1700,
          tiltDeg,
        ))
      )
        return false
      if (
        !(await drawStroke(
          handLoop(r.x + r.w / 2, r.y + 125, r.w * 0.4, 34),
          runId,
        ))
      )
        return false
      return writeHand(r.x + 26, r.y + 215, note, runId, 50)
    },
    [drawStroke, fly, model.monthly, writeHand],
  )

  const stopAutoPlay = useCallback(() => {
    playingRef.current = false
    setIsPlaying(false)
  }, [])

  const slamStamp = useCallback(
    async (runId: number): Promise<boolean> => {
      const ink = inkRef.current
      if (!ink) return false

      const g = createSvgEl('g', {})
      g.innerHTML =
        '<g fill="none" stroke="#c4161c">' +
        '<rect x="-390" y="-82" width="780" height="164" stroke-width="14" stroke-dasharray="260 5 180 4 210 5 140 4"/>' +
        '<rect x="-368" y="-60" width="736" height="120" stroke-width="4" stroke-dasharray="190 4 240 3 170 4"/>' +
        '</g>' +
        `<text y="24" text-anchor="middle" font-size="66" font-weight="700" font-family="'Old Standard TT', Georgia, serif" fill="#c4161c">${stampText}</text>`

      // Offset stamp to the right edge of the classified box, clear of both handwriting and bottom colophon credits
      const stampX = L.adBox.x + L.adBox.w - 84
      const stampY = L.adBox.y + L.adBox.h - 54
      const targetScale = 0.5

      if (!isReducedMotion()) {
        if (!(await tween(500, () => {}, runId))) return false
      }
      ink.appendChild(g)

      if (isReducedMotion()) {
        g.setAttribute(
          'transform',
          `translate(${stampX} ${stampY}) rotate(-10) scale(${targetScale})`,
        )
        g.setAttribute('opacity', '0.88')
        playStampThud()
        return runId === runRef.current
      }

      const ok = await tween(
        260,
        (k) => {
          const s = targetScale * (3.2 - 2.2 * k * k)
          g.setAttribute(
            'transform',
            `translate(${stampX} ${stampY}) rotate(-10) scale(${s})`,
          )
          g.setAttribute('opacity', String(0.88 * k))
        },
        runId,
      )
      if (!ok) return false

      playStampThud()
      const stageMain = mainRef.current
      if (stageMain) {
        stageMain.classList.remove('times-shake')
        void stageMain.offsetWidth
        stageMain.classList.add('times-shake')
      }
      return tween(1400, () => {}, runId)
    },
    [stampText, tween],
  )

  const foldPlane = useCallback(
    async (runId: number): Promise<boolean> => {
      const svg = svgRef.current
      if (!svg) return false

      if (!isReducedMotion() && typeof svg.animate === 'function') {
        playPaperWhoosh()
        const anim = svg.animate(
          [
            {
              clipPath:
                'polygon(0% 0%,50% 0%,100% 0%,100% 100%,50% 100%,0% 100%)',
              transform: 'perspective(1200px) rotateX(0deg) rotateZ(0deg) scale(1)',
              offset: 0,
            },
            {
              clipPath:
                'polygon(24% 22%,50% 0%,76% 22%,100% 100%,50% 76%,0% 100%)',
              transform: 'perspective(1200px) rotateX(34deg) rotateZ(-4deg) scale(0.76)',
              offset: 0.3,
            },
            {
              clipPath:
                'polygon(45% 24%,50% 0%,55% 24%,86% 100%,50% 78%,14% 100%)',
              transform: 'perspective(1200px) rotateX(56deg) rotateZ(18deg) scale(0.5)',
              offset: 0.56,
            },
            {
              clipPath:
                'polygon(45% 24%,50% 0%,55% 24%,86% 100%,50% 78%,14% 100%)',
              transform: 'perspective(1200px) translate(3vw,-3vh) rotateX(58deg) rotateZ(22deg) scale(0.49)',
              offset: 0.83,
            },
            {
              clipPath:
                'polygon(46% 25%,50% 0%,54% 25%,84% 100%,50% 80%,16% 100%)',
              transform:
                'perspective(1200px) translate(88vw,-92vh) rotateX(62deg) rotateZ(54deg) scale(0.1)',
              offset: 1,
            },
          ],
          { duration: 2600, easing: 'ease-in-out', fill: 'forwards' },
        )
        planeAnimRef.current = anim
        const ok = await tween(2600, () => {}, runId)
        if (!ok) {
          anim.cancel()
          return false
        }
      }

      if (runId !== runRef.current) return false
      setShowContact(true)
      return true
    },
    [tween],
  )

  const runScene = useCallback(
    async (targetPos: number): Promise<boolean> => {
      const id = ++runRef.current
      const prevPos = sceneRef.current
      const normalizedPos =
        ((targetPos % totalScenes) + totalScenes) % totalScenes
      const normalized = activeScenes[normalizedPos] ?? 0
      sceneRef.current = normalizedPos
      setSceneIndex(normalizedPos)

      planeAnimRef.current?.cancel()
      planeAnimRef.current = null
      setShowContact(false)
      setActiveIntelScene(null)

      // Stepping backwards or restarting rewinds stamp, ink, and chart cleanly
      if (normalizedPos <= prevPos || normalizedPos === 0) {
        inkRef.current?.replaceChildren()
        inkRef.current?.removeAttribute('data-ad-filled')
        if (normalized < 5) {
          setChartStage('idle')
        }
      }

      const tilt = SCENE_TILTS[normalized] ?? 0
      setPen(1500, camRef.current[1] - 300, 0)

      if (normalized === 0) {
        // Fill viewport with safe margins around masthead, headline, and persona
        camRef.current = [600, 345, 1360]
        applyView()
        if (svgRef.current) svgRef.current.style.transform = 'none'
        if (isReducedMotion()) {
          camRef.current = [600, 320, 1300]
          applyView()
          return true
        }
        return fly(600, 320, 1300, 620, id, 950, 0)
      }

      if (normalized === 1) {
        if (!(await fly(600, 260, 1280, 480, id, 1650, tilt))) return false
        if (!(await drawStroke('M140 345Q600 362 1060 338', id))) return false
      } else if (normalized === 2) {
        if (!(await fly(600, L.sub + 10, 1120, 400, id, 1650, tilt))) return false
        if (!(await drawStroke(handLoop(600, L.sub - 8, 360, 42), id)))
          return false
      } else if (normalized === 3) {
        const m1 = chronologicalMonths[0]
        if (
          !(await annotateMonth(m1.idx, m1.fallback, m1.note, id, tilt))
        )
          return false
      } else if (normalized === 4) {
        const m2 = chronologicalMonths[1]
        if (
          !(await annotateMonth(m2.idx, m2.fallback, m2.note, id, tilt))
        )
          return false
      } else if (normalized === 5) {
        setChartStage('idle')
        if (!(await fly(600, L.chartBase - 95, 1280, 520, id, 1750, tilt)))
          return false
        // 1. Pen draws the fresh graph axis outline (Y-axis + X-axis)
        const axisOutline = `M80 ${L.chartBase - L.chartH}V${L.chartBase}H1140`
        if (!(await drawStroke(axisOutline, id))) return false
        // 2. Bars rise from baseline
        setChartStage('bars')
        if (!isReducedMotion()) {
          if (!(await tween(550, () => {}, id))) return false
        }
        // 3. Pen draws the interview line across the bars
        if (model.monthly) {
          const mq = Math.max(1, ...model.monthly.map((d) => d[1]))
          const d = model.monthly
            .map(
              (pair, n) =>
                `${n ? 'L' : 'M'}${100 + n * 91} ${L.chartBase - (pair[1] / mq) * L.chartH}`,
            )
            .join('')
          if (!(await drawStroke(d, id))) return false
        } else {
          const vals = [
            model.entry.applications,
            model.entry.interviews,
            model.entry.rejections,
            model.entry.offers,
          ]
          const top = Math.max(1, ...vals)
          const d = vals
            .map(
              (v, k) =>
                `${k ? 'L' : 'M'}${210 + k * 240} ${L.chartBase - (v / top) * L.chartH}`,
            )
            .join('')
          if (!(await drawStroke(d, id))) return false
        }
        // 4. Labels fade in complete and pen parks clear
        setChartStage('complete')
        setPen(0, 0, 0)
      } else if (normalized === 6) {
        if (!(await fly(600, L.editorLine1 + 95, 1220, 520, id, 1750, tilt)))
          return false
        if (
          !(await writeHand(
            330,
            L.adBox.y - 26,
            isHired ? 'On the record for 2026.' : 'Still writing. Not done yet.',
            id,
            50,
          ))
        )
          return false
        // Pen exits frame immediately so the full Editor letter is unobstructed for 4 seconds
        setPen(1500, L.editorLine1 - 240, 0)
        if (!(await tween(4000, () => {}, id))) return false
        if (
          !(await fly(
            600,
            L.adBox.y + L.adBox.h / 2,
            1020,
            420,
            id,
            1850,
            -tilt,
          ))
        )
          return false
        if (
          !(await writeHand(L.adBox.x + 36, L.adBox.y + 68, adLine1, id, 50))
        )
          return false
        if (
          !(await writeHand(L.adBox.x + 36, L.adBox.y + 132, adLine2, id, 50))
        )
          return false
        if (
          !(await writeHand(L.adBox.x + 80, L.adBox.y + 194, adLine3, id, 50))
        )
          return false
        if (inkRef.current) {
          inkRef.current.setAttribute('data-ad-filled', '1')
        }
        setPen(1500, L.adBox.y - 240, 0)
      } else if (normalized === 7) {
        setPen(0, 0, 0)
        // Ensure the dashed classified box is never empty if jumped to directly or stepped back into
        const ink = inkRef.current
        if (ink && ink.getAttribute('data-ad-filled') !== '1') {
          const makeLine = (x: number, y: number, txt: string) => {
            const el = createSvgEl('text', {
              x,
              y,
              'font-size': 50,
              'font-family': "'Reenie Beanie', cursive",
              fill: '#0a0a0a',
            })
            el.textContent = txt
            ink.appendChild(el)
          }
          makeLine(L.adBox.x + 36, L.adBox.y + 68, adLine1)
          makeLine(L.adBox.x + 36, L.adBox.y + 132, adLine2)
          makeLine(L.adBox.x + 80, L.adBox.y + 194, adLine3)
          ink.setAttribute('data-ad-filled', '1')
        }
        if (!(await fly(600, L.adBox.y + 95, 1080, 520, id, 1750, 0)))
          return false
        return slamStamp(id)
      } else if (normalized >= 10) {
        setPen(0, 0, 0)
        setActiveIntelScene(normalized)
        if (!isReducedMotion() && playingRef.current) {
          if (!(await tween(3600, () => {}, id))) return false
        }
        return id === runRef.current
      } else if (normalized === 8) {
        setPen(0, 0, 0)
        return foldPlane(id)
      }

      if (!isReducedMotion()) {
        if (!(await tween(350, () => {}, id))) return false
      }
      setPen(0, 0, 0)
      return id === runRef.current
    },
    [
      activeScenes,
      adLine1,
      adLine2,
      adLine3,
      annotateMonth,
      applyView,
      chronologicalMonths,
      drawStroke,
      fly,
      foldPlane,
      isHired,
      model,
      setPen,
      slamStamp,
      totalScenes,
      tween,
      writeHand,
    ],
  )

  const handleNext = useCallback(() => {
    if (sceneRef.current >= totalScenes - 1) return
    unlockAudio()
    stopAutoPlay()
    void runScene(sceneRef.current + 1)
  }, [runScene, stopAutoPlay, totalScenes])

  const handleBack = useCallback(() => {
    if (sceneRef.current <= 0) return
    unlockAudio()
    stopAutoPlay()
    void runScene(sceneRef.current - 1)
  }, [runScene, stopAutoPlay])

  const handleSkip = useCallback(() => {
    unlockAudio()
    playButtonClick()
    runRef.current++
    stopAutoPlay()
    planeAnimRef.current?.cancel()
    planeAnimRef.current = null
    setPen(0, 0, 0)
    const lastPos = totalScenes - 1
    sceneRef.current = lastPos
    setSceneIndex(lastPos)
    setActiveIntelScene(null)
    setShowContact(true)
  }, [setPen, stopAutoPlay, totalScenes])

  const handleTogglePlay = useCallback(async () => {
    unlockAudio()
    if (playingRef.current) {
      runRef.current++
      planeAnimRef.current?.pause()
      if (svgRef.current) {
        svgRef.current.style.transition = 'none'
      }
      stopAutoPlay()
      return
    }
    playingRef.current = true
    setIsPlaying(true)
    const startFrom = sceneRef.current >= totalScenes - 1 ? 0 : sceneRef.current
    for (let idx = startFrom; playingRef.current && idx < totalScenes; idx++) {
      const completed = await runScene(idx)
      if (!completed || !playingRef.current) return
      if (idx < totalScenes - 1) {
        const pauseId = runRef.current
        const ok = await tween(1100, () => {}, pauseId)
        if (!ok || !playingRef.current) return
      }
    }
    stopAutoPlay()
  }, [runScene, stopAutoPlay, totalScenes, tween])

  const handleReplay = useCallback(async () => {
    unlockAudio()
    playButtonClick()
    runRef.current++
    planeAnimRef.current?.cancel()
    planeAnimRef.current = null
    setActiveIntelScene(null)
    setShowContact(false)
    inkRef.current?.replaceChildren()
    playingRef.current = true
    setIsPlaying(true)
    for (let idx = 0; playingRef.current && idx < totalScenes; idx++) {
      const completed = await runScene(idx)
      if (!completed || !playingRef.current) return
      if (idx < totalScenes - 1) {
        const pauseId = runRef.current
        const ok = await tween(1100, () => {}, pauseId)
        if (!ok || !playingRef.current) return
      }
    }
    stopAutoPlay()
  }, [runScene, stopAutoPlay, totalScenes, tween])

  const handleSvgClick = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      unlockAudio()
      stopAutoPlay()
      const svg = svgRef.current
      if (svg && model.monthly) {
        const ctm = svg.getScreenCTM()
        if (ctm) {
          const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(
            ctm.inverse(),
          )
          const hit = model.monthly.findIndex((_, n) => {
            const c = gridCell(n)
            return (
              pt.x > c.x &&
              pt.x < c.x + c.w &&
              pt.y > c.y &&
              pt.y < c.y + c.h
            )
          })
          if (hit >= 0) {
            const id = ++runRef.current
            const calls = model.monthly[hit][1]
            inkRef.current?.replaceChildren()
            void annotateMonth(
              hit,
              gridCell(hit),
              `${calls} call${calls === 1 ? '' : 's'}`,
              id,
              -0.8,
            ).then(() => {
              if (!isReducedMotion()) setPen(0, 0, 0)
            })
            return
          }
        }
      }
      void runScene(sceneRef.current + 1)
    },
    [annotateMonth, model.monthly, runScene, setPen, stopAutoPlay],
  )

  // Demo uses bundled sample listings (zero DB/function dependency); zero-offer live editions fetch real remote boards
  useEffect(() => {
    if (isDemo) {
      setJobs(DEMO_SAMPLE_JOBS)
      return
    }
    if (isHired) {
      setJobs(null)
      return
    }
    let active = true
    const params = new URLSearchParams()
    if (entry.role) params.set('role', entry.role)
    if (entry.dream_role) params.set('dreamRole', entry.dream_role)
    if (entry.top_skill) params.set('skill', entry.top_skill)
    fetch(`/.netlify/functions/jobs?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: JobClassifiedsResponse | null) => {
        if (active && data && Array.isArray(data.listings) && data.listings.length > 0) {
          setJobs(data)
        } else if (active) {
          setJobs(null)
        }
      })
      .catch(() => {
        if (active) setJobs(null)
      })
    return () => {
      active = false
    }
  }, [isDemo, isHired, entry.role, entry.dream_role, entry.top_skill])

  // Lock page scroll while the newspaper is open
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  // Autoplay muted visuals on mount (or land on initial scene immediately under reduced motion)
  useEffect(() => {
    let cancelled = false
    const start = async () => {
      if (cancelled) return
      if (isReducedMotion()) {
        await runScene(initialScene)
        return
      }
      playingRef.current = true
      setIsPlaying(true)
      for (let idx = initialScene; playingRef.current && idx < totalScenes; idx++) {
        const completed = await runScene(idx)
        if (!completed || !playingRef.current || cancelled) return
        if (idx < totalScenes - 1) {
          const pauseId = runRef.current
          const ok = await tween(1100, () => {}, pauseId)
          if (!ok || !playingRef.current || cancelled) return
        }
      }
      if (!cancelled) stopAutoPlay()
    }
    if (document.fonts) {
      void Promise.all([
        document.fonts.load('110px UnifrakturMaguntia'),
        document.fonts.load('700 24px "Old Standard TT"'),
        document.fonts.load('60px "Reenie Beanie"'),
      ])
        .catch(() => undefined)
        .then(() => void start())
    } else {
      void start()
    }
    return () => {
      cancelled = true
      runRef.current++
      playingRef.current = false
    }
  }, [initialScene, runScene, stopAutoPlay, totalScenes, tween])

  // Generate QR data URL once for the dedicated A4 print view
  useEffect(() => {
    type QRCtor = new (
      el: HTMLElement,
      opts: {
        text: string
        width: number
        height: number
        colorDark?: string
        colorLight?: string
      },
    ) => unknown
    const QRCode = (window as unknown as { QRCode?: QRCtor }).QRCode
    if (!QRCode) return
    try {
      const host = document.createElement('div')
      host.style.position = 'fixed'
      host.style.left = '-10000px'
      document.body.appendChild(host)
      new QRCode(host, {
        text: scanUrl,
        width: 140,
        height: 140,
        colorDark: '#151515',
        colorLight: '#ffffff',
      })
      const canvas = host.querySelector('canvas')
      const img = host.querySelector('img')
      const dataUrl = canvas ? canvas.toDataURL('image/png') : img?.src || ''
      document.body.removeChild(host)
      if (dataUrl) setPrintQrUrl(dataUrl)
    } catch {
      // fallback to text link in print view
    }
  }, [scanUrl])

  // Render QR code when Scene 8 contact screen is visible (with text fallback)
  useEffect(() => {
    if (!showContact) return
    const container = qrRef.current
    if (!container) return
    container.innerHTML = ''
    setQrRendered(false)

    type QRCtor = new (
      el: HTMLElement,
      opts: {
        text: string
        width: number
        height: number
        colorDark?: string
        colorLight?: string
      },
    ) => unknown
    const QRCode = (window as unknown as { QRCode?: QRCtor }).QRCode
    if (!QRCode) return

    try {
      new QRCode(container, {
        text: scanUrl,
        width: 92,
        height: 92,
        colorDark: '#151515',
        colorLight: '#e6e4df',
      })
      setQrRendered(true)
    } catch {
      setQrRendered(false)
    }
  }, [showContact, scanUrl])

  // Keep viewBox crisp on resize
  useEffect(() => {
    const el = mainRef.current
    if (!el) return
    const ro = new ResizeObserver(() => applyView())
    ro.observe(el)
    return () => ro.disconnect()
  }, [applyView])

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        handleNext()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handleBack()
      } else if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleBack, handleNext, onClose])

  return (
    <div className="times-stage" role="region" aria-label="The Rozgar Times">
      <header className="times-header">
        <div className="times-brand-group">
          <span className="times-brand">The Rozgar Times</span>
          {editionBadge && (
            <span className="times-edition-tag">{editionBadge}</span>
          )}
        </div>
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
          ref={svgRef}
          className="times-svg"
          onClick={handleSvgClick}
          role="img"
          aria-label={`The Rozgar Times, year-end edition for ${entry.display_name}`}
        >
          <defs>
            <linearGradient id="pen-barrel">
              <stop offset="0%" stopColor="#050505" />
              <stop offset="30%" stopColor="#999" />
              <stop offset="45%" stopColor="#333" />
              <stop offset="100%" stopColor="#000" />
            </linearGradient>
            <linearGradient id="pen-metal">
              <stop offset="0%" stopColor="#666" />
              <stop offset="35%" stopColor="#fff" />
              <stop offset="100%" stopColor="#777" />
            </linearGradient>
          </defs>

          <NewspaperPage model={model} liveChartStage={chartStage} />

          <g ref={inkRef} />

          <g ref={penRef} opacity={0} style={{ pointerEvents: 'none' }}>
            <path
              ref={penShadeRef}
              d="M0 0L90 -40L330 -170L345 -140L100 -15Z"
              fill="#000"
              opacity={0.3}
            />
            <g ref={penBodyRef} transform="rotate(38)">
              <path
                fill="url(#pen-metal)"
                d="M0 0L-14 -48L-12 -70H12L14 -48Z"
              />
              <path d="M0 -4V-42" stroke="#222" />
              <circle cy={-44} r={3} fill="#151515" />
              <rect
                x={-15}
                y={-125}
                width={30}
                height={58}
                rx={5}
                fill="url(#pen-barrel)"
              />
              <rect
                x={-21}
                y={-134}
                width={42}
                height={12}
                fill="url(#pen-metal)"
              />
              <rect
                x={-22}
                y={-400}
                width={44}
                height={268}
                rx={20}
                fill="url(#pen-barrel)"
              />
              <rect
                x={-22}
                y={-300}
                width={44}
                height={9}
                fill="url(#pen-metal)"
              />
              <rect
                x={17}
                y={-385}
                width={9}
                height={130}
                rx={4}
                fill="url(#pen-metal)"
              />
            </g>
          </g>
        </svg>

        {activeIntelScene === 10 && (
          <CareerXrayPage
            entry={entry}
            report={careerReport}
            editionBadge={editionBadge}
            usedFallback={usedFallback}
          />
        )}

        {activeIntelScene === 11 && (
          <ApplicationAutopsyPage
            entry={entry}
            report={careerReport}
            editionBadge={editionBadge}
            usedFallback={usedFallback}
          />
        )}

        {activeIntelScene === 12 && (
          <CareerPrescriptionPage
            entry={entry}
            report={careerReport}
            editionBadge={editionBadge}
            usedFallback={usedFallback}
          />
        )}

        {activeIntelScene === 13 && (
          <ParallelUniversePage
            entry={entry}
            report={careerReport}
            editionBadge={editionBadge}
            usedFallback={usedFallback}
          />
        )}

        {showContact && (
          <div
            className="times-contact times-contact-paper-wrap"
            role="region"
            aria-label="Classified edition end page"
          >
            <article className="times-classified-sheet broadsheet-paper-surface">
              <header className="times-classified-header">
                <div className="times-classified-meta-row">
                  <span>The Rozgar Times</span>
                  <span>{editionBadge ?? 'Year-end edition'}</span>
                </div>
                <div className="times-classified-head-main">
                  <div className="times-classified-title-block">
                    <h2 className="times-classified-headline">
                      {endHeadline}
                    </h2>
                    <p className="times-classified-byline">
                      <strong>{entry.display_name}</strong>
                      {entry.role ? ` — ${entry.role}` : ''}
                      {!isHired && entry.dream_role
                        ? ` · Seeking ${entry.dream_role}`
                        : isHired
                          ? ` · ${entry.offers} ${entry.offers === 1 ? 'offer' : 'offers'} in 2026`
                          : ''}
                    </p>
                    {archiveStanding && (
                      <p className="times-classified-standing">
                        {archiveStanding}
                      </p>
                    )}
                  </div>
                  <div
                    className="times-wanted-stamp"
                    aria-label={`${endStampShort} stamp`}
                  >
                    {endStampShort}
                  </div>
                </div>
              </header>

              <div
                className={`times-classified-body ${
                  (!isHired || isDemo) && jobs && jobs.listings.length > 0
                    ? ''
                    : 'times-classified-body-single'
                }`}
              >
                {(!isHired || isDemo) && jobs && jobs.listings.length > 0 && (
                  <section
                    className="times-vacant-col"
                    aria-label={
                      jobs.isSample
                        ? 'Sample classified job listings'
                        : 'Fitting remote roles'
                    }
                  >
                    <h3 className="times-classified-kicker">
                      {jobs.isSample
                        ? 'Situations Vacant · Sample Listings'
                        : 'Situations Vacant · Fitting Roles'}
                    </h3>
                    <ul className="times-vacant-list">
                      {jobs.listings.slice(0, 3).map((job) => {
                        const posted = formatShortDate(job.postedAt)
                        return (
                          <li
                            key={`${job.company}-${job.title}`}
                            className="times-vacant-item"
                          >
                            <div className="times-vacant-info">
                              <span className="times-vacant-role">
                                {job.title}
                              </span>
                              <span className="times-vacant-company">
                                {job.company} &middot; {job.location}
                                {job.source ? ` · ${job.source}` : ''}
                                {posted ? ` · ${posted}` : ''}
                              </span>
                              {job.fitReason && (
                                <span className="times-vacant-fit">
                                  {job.fitReason}
                                </span>
                              )}
                            </div>
                            <a
                              href={job.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="times-vacant-apply"
                            >
                              Apply
                            </a>
                          </li>
                        )
                      })}
                    </ul>
                    <p className="times-vacant-source">
                      {jobs.isSample
                        ? 'Sample listings · Illustrative only (zero-offer live editions pull real remote boards)'
                        : `Source: ${jobs.source ?? 'Remote job board'}${
                            jobs.cachedAt
                              ? ` · ${jobs.cachedFallback ? 'Last cached' : 'Cached'} ${
                                  formatShortDate(jobs.cachedAt) ?? ''
                                }`
                              : ''
                          }`}
                    </p>
                  </section>
                )}

                <section
                  className="times-share-col"
                  aria-label="Share and print edition"
                >
                  <h3 className="times-classified-kicker">
                    Share This Edition
                  </h3>
                  <div className="times-share-qr-row">
                    <div className="times-share-qr-frame">
                      <div
                        ref={qrRef}
                        className={`times-share-qr-box ${
                          qrRendered ? '' : 'times-qr-empty'
                        }`}
                        aria-label="QR code to this edition"
                      />
                      {!qrRendered && (
                        <p className="times-share-qr-fallback">{scanUrl}</p>
                      )}
                    </div>
                    <div className="times-share-actions-grid">
                      <button
                        type="button"
                        className="broadsheet-notice-btn broadsheet-notice-btn-main times-share-btn"
                        onClick={() => {
                          unlockAudio()
                          playButtonClick()
                          onCopyLink?.()
                        }}
                      >
                        Copy link
                      </button>
                      <button
                        type="button"
                        className="broadsheet-notice-btn times-share-btn"
                        disabled={isDownloading}
                        onClick={() => void handleDownloadFrontPage()}
                      >
                        {isDownloading ? 'Saving…' : 'Download front page PNG'}
                      </button>
                      <button
                        type="button"
                        className="broadsheet-notice-btn times-share-btn"
                        onClick={handlePrint}
                      >
                        Print this edition
                      </button>
                      <button
                        type="button"
                        className="broadsheet-notice-btn times-share-btn"
                        disabled={isDownloadingReport}
                        onClick={() => void handleDownloadCareerReport()}
                      >
                        {isDownloadingReport
                          ? 'Saving…'
                          : 'Download career report PNG'}
                      </button>
                      <button
                        type="button"
                        className="broadsheet-notice-btn times-share-btn"
                        onClick={handlePrintCareerReport}
                      >
                        Print career report PDF
                      </button>
                      {onMakeMine && (
                        <button
                          type="button"
                          className="broadsheet-notice-btn broadsheet-notice-btn-secondary times-share-btn"
                          onClick={() => {
                            unlockAudio()
                            playButtonClick()
                            onMakeMine()
                          }}
                        >
                          Create yours
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              </div>

              <footer className="times-classified-colophon">
                <span>{colophonText}</span>
                {hasOwnerToken && onDeleteEdition && (
                  <span className="times-owner-delete-wrap">
                    {' · '}
                    {confirmDelete ? (
                      <button
                        type="button"
                        className="times-owner-delete-btn"
                        disabled={isDeleting}
                        onClick={async () => {
                          setIsDeleting(true)
                          const ok = await onDeleteEdition()
                          if (!ok) {
                            setIsDeleting(false)
                            setConfirmDelete(false)
                          }
                        }}
                      >
                        {isDeleting ? 'Deleting…' : 'Confirm delete'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="times-owner-delete-btn"
                        onClick={() => setConfirmDelete(true)}
                      >
                        Delete my edition
                      </button>
                    )}
                  </span>
                )}
              </footer>
            </article>
          </div>
        )}
      </main>

      <nav className="times-nav" aria-label="Scene and edition controls">
        <button
          type="button"
          className="times-btn"
          disabled={sceneIndex === 0}
          onClick={handleBack}
        >
          Back
        </button>
        <button
          type="button"
          className="times-btn"
          disabled={sceneIndex >= totalScenes - 1}
          onClick={handleNext}
        >
          Next
        </button>
        <button
          type="button"
          className="times-btn"
          onClick={() => void handleTogglePlay()}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        {!showContact ? (
          <button type="button" className="times-btn" onClick={handleSkip}>
            Skip
          </button>
        ) : (
          <button
            type="button"
            className="times-btn"
            onClick={() => void handleReplay()}
          >
            Replay
          </button>
        )}
        <span className="times-scene-count" aria-live="polite">
          {sceneIndex + 1} / {totalScenes}
        </span>
        <button
          type="button"
          className="times-btn"
          disabled={isDownloadingPage}
          onClick={() => void handleDownloadThisPage()}
        >
          {isDownloadingPage ? 'Saving…' : 'Download this page PNG'}
        </button>
        {!showContact && (
          <>
            <button
              type="button"
              className="times-btn"
              onClick={() => void handleReplay()}
            >
              Replay
            </button>
            <button
              type="button"
              className="times-btn"
              disabled={isDownloading}
              onClick={() => void handleDownloadFrontPage()}
            >
              {isDownloading ? 'Saving…' : 'Download front page PNG'}
            </button>
            <button type="button" className="times-btn" onClick={handlePrint}>
              Print this edition
            </button>
          </>
        )}
      </nav>

      {/* Dedicated clean one-page A4 print edition (visible only in @media print) */}
      <div className="times-print-edition" aria-hidden="true">
        <svg
          ref={printSvgRef}
          className="times-print-svg"
          viewBox={`0 ${model.pageTop} ${PAGE_W} ${model.pageHeight}`}
          fontFamily="'Old Standard TT', Georgia, serif"
          fill="#151515"
        >
          <NewspaperPage model={model} />

          {/* Handwritten ad inside the dashed box */}
          <text
            x={L.adBox.x + 36}
            y={L.adBox.y + 68}
            fontSize={50}
            fontFamily="'Reenie Beanie', cursive"
            fill="#151515"
          >
            {adLine1}
          </text>
          <text
            x={L.adBox.x + 36}
            y={L.adBox.y + 130}
            fontSize={50}
            fontFamily="'Reenie Beanie', cursive"
            fill="#151515"
          >
            {adLine2}
          </text>
          <text
            x={L.adBox.x + 80}
            y={L.adBox.y + 192}
            fontSize={50}
            fontFamily="'Reenie Beanie', cursive"
            fill="#151515"
          >
            {adLine3}
          </text>

          {/* Offset red stamp (clear of both handwritten lines and bottom colophon) */}
          <g
            transform={`translate(${L.adBox.x + L.adBox.w - 84} ${L.adBox.y + L.adBox.h - 54}) rotate(-10) scale(0.5)`}
            opacity={0.86}
          >
            <rect
              x={-260}
              y={-64}
              width={520}
              height={128}
              fill="none"
              stroke="#c4161c"
              strokeWidth={11}
            />
            <rect
              x={-246}
              y={-50}
              width={492}
              height={100}
              fill="none"
              stroke="#c4161c"
              strokeWidth={3}
            />
            <text
              x={0}
              y={16}
              textAnchor="middle"
              fontSize={48}
              fontWeight={700}
              letterSpacing={4}
              fill="#c4161c"
            >
              {stampText}
            </text>
          </g>

          {/* Corner QR code for the printed sheet */}
          {printQrUrl && (
            <g>
              <rect
                x={985}
                y={L.adBox.y + 22}
                width={156}
                height={186}
                fill="#ffffff"
                stroke="#151515"
                strokeWidth={2}
              />
              <image
                href={printQrUrl}
                x={995}
                y={L.adBox.y + 32}
                width={136}
                height={136}
              />
              <text
                x={1063}
                y={L.adBox.y + 190}
                textAnchor="middle"
                fontSize={13}
                fontWeight={700}
                fill="#151515"
              >
                SCAN EDITION
              </text>
            </g>
          )}
        </svg>
      </div>
      <CareerReportPrintSheet
        entry={entry}
        report={careerReport}
        editionBadge={editionBadge}
        usedFallback={usedFallback}
        scanUrl={scanUrl}
        qrDataUrl={printQrUrl}
        colophonText={colophonText}
      />
    </div>
  )
}
