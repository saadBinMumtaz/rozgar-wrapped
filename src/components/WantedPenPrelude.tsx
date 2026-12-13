import { useEffect, useRef, useState } from 'react'
import { playPenScratch, playStampThud } from '../utils/sound'

interface WantedPenPreludeProps {
  onDone: () => void
}

const LINES = [
  { text: 'WANTED: one fair chance.', x: 64, y: 102, w: 460 },
  { text: 'Your year in black and white.', x: 64, y: 168, w: 500 },
  { text: 'Tell the editor.', x: 64, y: 234, w: 310 },
] as const

export default function WantedPenPrelude({ onDone }: WantedPenPreludeProps) {
  const clip0Ref = useRef<SVGRectElement | null>(null)
  const clip1Ref = useRef<SVGRectElement | null>(null)
  const clip2Ref = useRef<SVGRectElement | null>(null)
  const penRef = useRef<SVGGElement | null>(null)
  const penBodyRef = useRef<SVGGElement | null>(null)
  const penShadeRef = useRef<SVGPathElement | null>(null)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  const [stampLanded, setStampLanded] = useState(false)

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const clips = [clip0Ref.current, clip1Ref.current, clip2Ref.current]
    const pen = penRef.current
    const penBody = penBodyRef.current
    const penShade = penShadeRef.current
    if (!pen || !penBody || !penShade || clips.some((c) => !c)) return

    if (reduced) {
      clips.forEach((c, i) => c?.setAttribute('width', String(LINES[i].w + 40)))
      pen.setAttribute('opacity', '0')
      setStampLanded(true)
      onDoneRef.current()
      return
    }

    clips.forEach((c) => c?.setAttribute('width', '0'))
    pen.setAttribute('opacity', '0')

    let rafId = 0
    let doneTimer: number | null = null
    let cancelled = false
    const linePlayed = [false, false, false]
    let stampPlayed = false

    const setPen = (x: number, y: number, op: number, lift = 0, tilt = 0) => {
      pen.setAttribute('transform', `translate(${x} ${y - lift}) scale(0.32)`)
      pen.setAttribute('opacity', String(op))
      penBody.setAttribute('transform', `rotate(${38 + tilt})`)
      penShade.setAttribute(
        'transform',
        `translate(${lift * 0.35} ${lift * 0.5})`,
      )
      penShade.setAttribute('opacity', String(Math.max(0.06, 0.24 - lift / 220)))
    }

    // Comfortable reading timeline (~4.75s total); click anywhere or Skip writing exits immediately
    const windows = [
      { start: 140, dur: 940 },
      { start: 1200, dur: 1020 },
      { start: 2340, dur: 680 },
    ]
    const t0 = performance.now()

    const tick = (now: number) => {
      if (cancelled) return
      const elapsed = now - t0

      if (elapsed < windows[0].start) {
        const k = elapsed / windows[0].start
        setPen(LINES[0].x, LINES[0].y - 14, k, 50 * (1 - k), -4 * (1 - k))
        rafId = requestAnimationFrame(tick)
        return
      }

      for (let i = 0; i < LINES.length; i++) {
        const w = windows[i]
        const line = LINES[i]
        if (elapsed >= w.start && elapsed < w.start + w.dur) {
          if (!linePlayed[i]) {
            linePlayed[i] = true
            playPenScratch(w.dur / 1000)
          }
          const k = (elapsed - w.start) / w.dur
          clips[i]?.setAttribute('width', String(line.w * k + 12))
          const wobble = Math.sin(k * line.text.length * 4.5) * 6
          setPen(line.x + line.w * k, line.y - 12 + wobble, 1, 0, Math.sin(k * Math.PI) * 5)
          rafId = requestAnimationFrame(tick)
          return
        }
        if (elapsed >= w.start + w.dur) {
          clips[i]?.setAttribute('width', String(line.w + 40))
        }
        // Glide between line i and line i+1
        const nextW = windows[i + 1]
        if (nextW && elapsed >= w.start + w.dur && elapsed < nextW.start) {
          const k = (elapsed - (w.start + w.dur)) / (nextW.start - (w.start + w.dur))
          const nextLine = LINES[i + 1]
          const gx = line.x + line.w + (nextLine.x - (line.x + line.w)) * k
          const gy = line.y - 12 + (nextLine.y - line.y) * k
          setPen(gx, gy, 1, Math.sin(k * Math.PI) * 45, 0)
          rafId = requestAnimationFrame(tick)
          return
        }
      }

      const endDraw = windows[2].start + windows[2].dur
      if (elapsed < endDraw + 220) {
        const k = (elapsed - endDraw) / 220
        const last = LINES[2]
        setPen(last.x + last.w + 24 * k, last.y - 12, 1 - k, 65 * k, -6 * k)
        rafId = requestAnimationFrame(tick)
        return
      }

      pen.setAttribute('opacity', '0')

      if (!stampPlayed && elapsed >= 3340) {
        stampPlayed = true
        setStampLanded(true)
        playStampThud()
        doneTimer = window.setTimeout(() => {
          if (!cancelled) onDoneRef.current()
        }, 1400)
        return
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      if (doneTimer !== null) window.clearTimeout(doneTimer)
    }
  }, [])

  return (
    <div
      className="wanted-prelude-wrap"
      role="region"
      aria-label="Writing your classified ad — click anywhere to skip"
      onClick={onDone}
      style={{ cursor: 'pointer' }}
    >
      <div className="wanted-prelude-box">
        <div className="wanted-prelude-kicker">
          <span>CLASSIFIED DESK &middot; 2026</span>
          <button
            type="button"
            className="broadsheet-refold-btn wanted-skip-btn"
            onClick={onDone}
          >
            Skip writing
          </button>
        </div>

        <svg
          className="wanted-prelude-svg"
          viewBox="0 0 760 285"
          role="img"
          aria-label="WANTED: one fair chance. Your year in black and white. Tell the editor."
        >
          <defs>
            <linearGradient id="prelude-pen-barrel">
              <stop offset="0%" stopColor="#050505" />
              <stop offset="30%" stopColor="#999" />
              <stop offset="45%" stopColor="#333" />
              <stop offset="100%" stopColor="#000" />
            </linearGradient>
            <linearGradient id="prelude-pen-metal">
              <stop offset="0%" stopColor="#666" />
              <stop offset="35%" stopColor="#fff" />
              <stop offset="100%" stopColor="#777" />
            </linearGradient>
            <clipPath id="wanted-clip-0">
              <rect ref={clip0Ref} x="54" y="42" width="0" height="82" />
            </clipPath>
            <clipPath id="wanted-clip-1">
              <rect ref={clip1Ref} x="54" y="108" width="0" height="82" />
            </clipPath>
            <clipPath id="wanted-clip-2">
              <rect ref={clip2Ref} x="54" y="174" width="0" height="82" />
            </clipPath>
          </defs>

          <rect
            x="18"
            y="16"
            width="724"
            height="252"
            fill="none"
            stroke="#151515"
            strokeWidth="2"
            strokeDasharray="8 6"
          />

          {LINES.map((line, idx) => (
            <text
              key={line.text}
              x={line.x}
              y={line.y}
              fontSize="54"
              fontFamily="'Reenie Beanie', cursive"
              fill="#151515"
              clipPath={`url(#wanted-clip-${idx})`}
            >
              {line.text}
            </text>
          ))}

          {stampLanded && (
            <g
              className="wanted-prelude-stamp"
              transform="translate(595 212) rotate(-10)"
            >
              <rect
                x="-118"
                y="-30"
                width="236"
                height="60"
                fill="none"
                stroke="#c4161c"
                strokeWidth="5"
              />
              <rect
                x="-111"
                y="-23"
                width="222"
                height="46"
                fill="none"
                stroke="#c4161c"
                strokeWidth="1.5"
              />
              <text
                x="0"
                y="8"
                textAnchor="middle"
                fontSize="20"
                fontWeight="700"
                letterSpacing="3"
                fontFamily="'Old Standard TT', Georgia, serif"
                fill="#c4161c"
              >
                PRESS READY
              </text>
            </g>
          )}

          {/* Exact fountain pen geometry & shadow */}
          <g ref={penRef} opacity={0} style={{ pointerEvents: 'none' }}>
            <path
              ref={penShadeRef}
              d="M0 0L90 -40L330 -170L345 -140L100 -15Z"
              fill="#000"
              opacity={0.22}
            />
            <g ref={penBodyRef} transform="rotate(38)">
              <path
                fill="url(#prelude-pen-metal)"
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
                fill="url(#prelude-pen-barrel)"
              />
              <rect
                x={-21}
                y={-134}
                width={42}
                height={12}
                fill="url(#prelude-pen-metal)"
              />
              <rect
                x={-22}
                y={-400}
                width={44}
                height={268}
                rx={20}
                fill="url(#prelude-pen-barrel)"
              />
              <rect
                x={-22}
                y={-300}
                width={44}
                height={9}
                fill="url(#prelude-pen-metal)"
              />
              <rect
                x={17}
                y={-385}
                width={9}
                height={130}
                rx={4}
                fill="url(#prelude-pen-metal)"
              />
            </g>
          </g>
        </svg>
      </div>
    </div>
  )
}
