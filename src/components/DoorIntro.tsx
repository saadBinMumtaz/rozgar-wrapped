import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { createIntroAudio, type IntroAudioEngine } from '../utils/introAudio'

export interface DoorIntroProps {
  muted: boolean
  onToggleMute: () => void
  onComplete: () => void
}

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, W: number, H: number) => void,
): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (ctx) draw(ctx, w, h)
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 8
  return t
}

function drawNewspaperPage(
  x: CanvasRenderingContext2D,
  W: number,
  H: number,
): void {
  x.fillStyle = '#e6e4df'
  x.fillRect(0, 0, W, H)
  x.fillStyle = '#151515'
  x.textAlign = 'center'

  const rule = (y: number, h = 3) => x.fillRect(50, y, W - 100, h)
  const text = (s: string, y: number, f: string) => {
    x.font = f
    x.fillText(s, W / 2, y, W - 110)
  }

  rule(45)
  text('Lahore, December 2026. Year-end edition', 85, '26px "Old Standard TT"')
  rule(105)
  text('The Rozgar Times', 235, '130px UnifrakturMaguntia')
  rule(275, 8)
  rule(290)
  text('Vol. I, No. 2026. Job Hunt Year-in-Review', 328, '26px "Old Standard TT"')
  rule(345)
  text('You looked for work all year.', 445, 'bold 70px "Old Standard TT"')
  text('That is front-page news.', 530, 'bold 70px "Old Standard TT"')
  rule(580)

  for (let col = 0; col < 3; col++) {
    const l = 55 + col * 310
    for (let y = 620; y < 1320; y += 17) {
      if (y > 675 && y < 715) continue
      x.globalAlpha = 0.55
      x.fillRect(l, y, 200 + Math.random() * 75, 6)
    }
    x.globalAlpha = 1
    x.font = 'bold 30px "Old Standard TT"'
    x.textAlign = 'left'
    x.fillText(['Press Notice', 'Classifieds', 'Recent Editions'][col], l, 703)
    if (col) x.fillRect(l - 18, 600, 2, 720)
  }

  for (let i = 0; i < 9000; i++) {
    x.globalAlpha = 0.07
    x.fillRect(Math.random() * W, Math.random() * H, 2, 2)
  }
  x.globalAlpha = 1
}

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const ramp = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const ease = (v: number) => v * v * (3 - 2 * v)
const mix = (a: number, b: number, v: number) => a + (b - a) * v

export default function DoorIntro({
  muted,
  onToggleMute,
  onComplete,
}: DoorIntroProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const grainRef = useRef<HTMLCanvasElement | null>(null)
  const beginRef = useRef<(() => void) | null>(null)
  const unfoldRef = useRef<(() => void) | null>(null)
  const audioRef = useRef<IntroAudioEngine | null>(null)
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const completeRef = useRef(onComplete)
  completeRef.current = onComplete

  const [showHint, setShowHint] = useState(false)
  const [showWhite, setShowWhite] = useState(false)
  const [showGate, setShowGate] = useState(false)
  const [tabHidden, setTabHidden] = useState(false)

  // Lock page scroll while intro is active so fixed controls are always scroll-independent
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.scrollTo({ top: 0, behavior: 'auto' })
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [])

  // Keep intro AudioContext gain synced with mute state
  useEffect(() => {
    audioRef.current?.setMuted(muted)
    if (!muted && audioRef.current) {
      void audioRef.current.tryResume().then((running) => {
        if (running) audioRef.current?.startScoreAndAmbience()
      })
    }
  }, [muted])

  // Film grain canvas (320x320 noise; skipped on mobile to keep main thread & GPU clear for audio)
  useEffect(() => {
    if (window.innerWidth <= 768) return
    const canvas = grainRef.current
    if (!canvas) return
    const gc = canvas.getContext('2d')
    if (!gc) return
    canvas.width = 320
    canvas.height = 320
    const id = gc.createImageData(320, 320)
    for (let i = 0; i < id.data.length; i += 4) {
      const v = Math.random() * 255
      id.data[i] = v
      id.data[i + 1] = v
      id.data[i + 2] = v
      id.data[i + 3] = 255
    }
    gc.putImageData(id, 0, 0)
  }, [])

  const handleGateClick = useCallback(() => {
    setShowGate(false)
    const audio = audioRef.current
    if (audio) {
      void audio.tryResume().finally(() => {
        beginRef.current?.()
      })
    } else {
      beginRef.current?.()
    }
  }, [])

  useEffect(() => {
    let disposed = false
    let rafId = 0
    let renderer: THREE.WebGLRenderer | null = null
    let onResize: (() => void) | null = null
    let onPointerMove: ((e: PointerEvent) => void) | null = null
    let onKeyDown: ((e: KeyboardEvent) => void) | null = null
    let onVisibility: (() => void) | null = null
    const timers: number[] = []

    const initScene = () => {
      if (disposed || !hostRef.current) return
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true })
      } catch {
        completeRef.current()
        return
      }

      const R = renderer
      const isCompactViewport = () =>
        window.innerWidth <= 768 ||
        (typeof navigator !== 'undefined' &&
          /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent))
      const applyPixelRatio = () => {
        const cap = isCompactViewport() ? 1.0 : 1.5
        R.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap))
      }
      applyPixelRatio()
      R.localClippingEnabled = true
      R.shadowMap.enabled = true
      R.toneMapping = THREE.ACESFilmicToneMapping
      R.toneMappingExposure = 1.2
      R.shadowMap.type = isCompactViewport()
        ? THREE.PCFShadowMap
        : THREE.PCFSoftShadowMap
      hostRef.current.appendChild(R.domElement)

      const S = new THREE.Scene()
      const C = new THREE.PerspectiveCamera(40, 1, 0.1, 100)

      onResize = () => {
        if (!renderer) return
        applyPixelRatio()
        renderer.setSize(window.innerWidth, window.innerHeight)
        const a = window.innerWidth / Math.max(1, window.innerHeight)
        C.aspect = a
        C.fov = a < 1 ? (2 * Math.atan(0.27 / a) * 180) / Math.PI : 40
        C.updateProjectionMatrix()
      }
      window.addEventListener('resize', onResize)
      onResize()

      S.add(new THREE.AmbientLight(0xffffff, 0.28))
      const key = new THREE.SpotLight(0xffffff, 1.15, 30, 0.55, 0.8)
      key.position.set(-3, 4, 7)
      key.castShadow = true
      const shadowRes = isCompactViewport() ? 256 : 1024
      key.shadow.mapSize.set(shadowRes, shadowRes)
      S.add(key)

      // Dark wooden door with brass LETTERS plate, screws, trim, slit, flap
      const door = new THREE.Group()
      S.add(door)

      const wood = makeCanvasTex(1024, 1024, (x, W, H) => {
        x.fillStyle = '#343434'
        x.fillRect(0, 0, W, H)
        for (let i = 0; i < 2600; i++) {
          const v = (20 + Math.random() * 55) | 0
          x.strokeStyle = `rgba(${v},${v},${v},.5)`
          x.lineWidth = Math.random() * 3
          const px = Math.random() * W
          const py = Math.random() * H
          x.beginPath()
          x.moveTo(px, py)
          x.bezierCurveTo(px + 6, py + 80, px - 6, py + 160, px + 2, py + 260)
          x.stroke()
        }
        x.fillStyle = '#000'
        for (const px of [250, 770]) x.fillRect(px, 0, 5, H)
      })

      const mat = (
        c: number,
        o?: THREE.MeshStandardMaterialParameters,
      ): THREE.MeshStandardMaterial =>
        new THREE.MeshStandardMaterial({ color: c, transparent: true, ...o })

      const box = (
        w: number,
        h: number,
        d: number,
        m: THREE.Material,
        x: number,
        y: number,
        z: number,
        p: THREE.Object3D = door,
      ) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
        b.position.set(x, y, z)
        b.receiveShadow = true
        b.castShadow = true
        p.add(b)
        return b
      }

      box(
        14,
        14,
        0.1,
        mat(0xffffff, {
          map: wood,
          bumpMap: wood,
          bumpScale: 0.025,
          roughness: 0.55,
        }),
        0,
        0,
        -0.08,
      )

      const brass = mat(0x999999, { metalness: 0.75, roughness: 0.32 })
      const dark = mat(0x000000, { roughness: 1 })
      box(3.6, 0.95, 0.1, brass, 0, 0, 0)
      box(3.1, 0.34, 0.02, dark, 0, 0, 0.055)

      for (const sx of [-1.68, 1.68]) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 20), brass)
        s.position.set(sx, 0, 0.06)
        door.add(s)
        const slot = box(0.09, 0.015, 0.01, dark, sx, 0, 0.13)
        slot.rotation.z = sx
      }

      const trim = mat(0x555555, { map: wood, roughness: 0.45 })
      for (const cy of [1.75, -1.75]) {
        for (const d of [-1, 1]) {
          box(3.6, 0.13, 0.1, trim, 0, cy + d * 0.95, 0)
          box(0.13, 2.03, 0.1, trim, d * 1.74, cy, 0)
          box(3.1, 0.04, 0.05, trim, 0, cy + d * 0.75, -0.01)
          box(0.04, 1.5, 0.05, trim, d * 1.53, cy, -0.01)
        }
      }

      const signTex = makeCanvasTex(512, 68, (x) => {
        x.font = 'bold 46px "Old Standard TT"'
        x.textAlign = 'center'
        x.fillStyle = '#ddd'
        x.fillText('L E T T E R S', 256, 52)
        x.fillStyle = '#111'
        x.fillText('L E T T E R S', 256, 50)
      })
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.2),
        mat(0xffffff, { map: signTex }),
      )
      sign.position.set(0, -0.33, 0.052)
      door.add(sign)

      const glow = new THREE.MeshBasicMaterial({
        color: 0xbbbbbb,
        transparent: true,
      })
      const slit = box(3, 0.035, 0.01, glow, 0, -0.145, 0.07)

      const flap = new THREE.Group()
      flap.position.set(0, 0.2, 0.12)
      door.add(flap)
      box(3.2, 0.32, 0.05, brass, 0, -0.16, 0, flap)

      // Folded newspaper: top half + hinged lower half + thickness + under sheet
      const full = makeCanvasTex(1024, 1365, drawNewspaperPage)
      const half = (v: number) => {
        const t = full.clone()
        t.needsUpdate = true
        t.repeat.set(1, 0.5)
        t.offset.set(0, v)
        return t
      }
      const clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.11)
      const pm = (t: THREE.Texture) =>
        new THREE.MeshStandardMaterial({
          map: t,
          roughness: 0.95,
          emissive: 0xffffff,
          emissiveMap: t,
          emissiveIntensity: 0.18,
          bumpMap: t,
          bumpScale: 0.006,
          side: THREE.DoubleSide,
          clippingPlanes: [clip],
        })

      const paper = new THREE.Group()
      S.add(paper)

      const paperSegX = isCompactViewport() ? 12 : 20
      const paperSegY = isCompactViewport() ? 14 : 24
      const sheet = (t: THREE.Texture, p: THREE.Object3D) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(2.8, 1.867, paperSegX, paperSegY),
          pm(t),
        )
        m.castShadow = true
        p.add(m)
        return m
      }
      const top = sheet(half(0.5), paper)
      const hinge = new THREE.Group()
      hinge.position.y = -0.933
      paper.add(hinge)
      const low = sheet(half(0), hinge)
      low.position.y = -0.933
      hinge.rotation.x = Math.PI - 0.025
      const thick = box(
        2.8,
        1.85,
        0.04,
        new THREE.MeshStandardMaterial({
          color: 0xbab7ae,
          clippingPlanes: [clip],
        }),
        0,
        0,
        -0.035,
        paper,
      )
      const under = sheet(half(0), paper)
      under.position.z = -0.065

      // Gloved leather fingers pushing on shove #3
      const leather = mat(0x2b2b2b, {
        roughness: 0.42,
        clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.11)],
      })
      const hand = new THREE.Group()
      S.add(hand)
      for (const [fx, fl] of [
        [0.45, 0],
        [0.68, -0.05],
      ]) {
        const f = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.11, 0.9, 20),
          leather,
        )
        f.rotation.x = Math.PI / 2
        f.position.set(fx, 0.09, fl - 0.45)
        f.castShadow = true
        hand.add(f)
        const tip = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 20, 16),
          leather,
        )
        tip.position.set(fx, 0.09, fl)
        hand.add(tip)
      }

      const lamp = new THREE.PointLight(0xffffff, 0, 7, 2)
      S.add(lamp)

      let mx = 0
      let my = 0
      let sx = 0
      let sy = 0
      onPointerMove = (e: PointerEvent) => {
        mx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1
        my = 1 - (e.clientY / Math.max(1, window.innerHeight)) * 2
      }
      window.addEventListener('pointermove', onPointerMove)

      const bend = (
        m: THREE.Mesh,
        flip: number,
        cz: number,
        k: number,
        fl: number,
        t: number,
      ) => {
        const pos = m.geometry.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pos.count; i++) {
          const y = flip * pos.getY(i)
          const d = Math.max(0, cz - y - 0.11)
          pos.setZ(
            i,
            flip *
              (-0.075 * d * d * k +
                Math.sin(y * 3.5 + pos.getX(i) * 1.5 + t * 13) * 0.07 * fl),
          )
        }
        pos.needsUpdate = true
        m.geometry.computeVertexNormals()
      }

      // Radial floor light pool
      const poolMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        map: makeCanvasTex(256, 256, (x) => {
          const g = x.createRadialGradient(128, 128, 0, 128, 128, 128)
          g.addColorStop(0, '#555')
          g.addColorStop(1, 'rgba(0,0,0,0)')
          x.fillStyle = g
          x.fillRect(0, 0, 256, 256)
        }),
      })
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), poolMat)
      pool.position.z = 2.2
      S.add(pool)

      // Dust motes
      const dustGeo = new THREE.BufferGeometry()
      const dp: number[] = []
      for (let i = 0; i < 260; i++) {
        dp.push(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 6,
          Math.random() * 4,
        )
      }
      dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3))
      const motes = new THREE.Points(
        dustGeo,
        new THREE.PointsMaterial({
          color: 0xaaaaaa,
          size: 0.014,
          transparent: true,
          opacity: 0.6,
        }),
      )
      S.add(motes)

      // Additive light shaft under slot
      const shaftMat = new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        map: makeCanvasTex(256, 256, (x) => {
          const g = x.createLinearGradient(0, 0, 0, 256)
          g.addColorStop(0, 'rgba(255,255,255,.22)')
          g.addColorStop(1, 'rgba(255,255,255,0)')
          x.filter = 'blur(10px)'
          x.fillStyle = g
          x.beginPath()
          x.moveTo(20, 0)
          x.lineTo(236, 0)
          x.lineTo(256, 256)
          x.lineTo(0, 256)
          x.fill()
        }),
      })
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), shaftMat)
      shaft.position.set(0, -1.45, 0.1)
      S.add(shaft)

      // Landing dust puff
      const puffGeo = new THREE.BufferGeometry()
      const pv: number[] = []
      for (let i = 0; i < 220; i++) {
        const a = Math.random() * 6.283
        const k = 0.7 + Math.random() * 0.6
        pv.push(Math.cos(a) * 1.5 * k, Math.sin(a) * k, Math.random() * 0.3)
      }
      puffGeo.setAttribute('position', new THREE.Float32BufferAttribute(pv, 3))
      const puffMat = new THREE.PointsMaterial({
        color: 0xbbbbbb,
        size: 0.025,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
      const puff = new THREE.Points(puffGeo, puffMat)
      puff.position.set(0, 0, 2.45)
      S.add(puff)

      const audio = createIntroAudio(mutedRef.current)
      audioRef.current = audio

      // Exact timeline state
      let t0: number | null = null
      let open = 0
      let openAt = 0
      let landed = false
      let endTriggered = false
      const done: Record<string, boolean> = {}

      const cue = (name: string, at: number, t: number, fn: () => void) => {
        if (t > at && !done[name]) {
          done[name] = true
          if (t - at < 0.3) fn()
        }
      }

      const finishIntro = () => {
        if (disposed || endTriggered) return
        endTriggered = true
        completeRef.current()
      }

      const unfold = () => {
        if (!landed || open > 0) return
        openAt = performance.now()
        open = 0.001
        setShowHint(false)
        try {
          audio?.playUnfoldFinale()
        } catch {
          // Never block unfold on audio errors
        }
        // Hard 2-second timeout guarantees settled front page regardless of animation, audio, or rAF
        timers.push(
          window.setTimeout(() => {
            if (!disposed) setShowWhite(true)
          }, 1350),
          window.setTimeout(() => {
            finishIntro()
          }, 2000),
        )
      }
      unfoldRef.current = unfold

      const markLanded = () => {
        if (disposed || landed) return
        // Never leave the paper frozen mid-throw: snap timeline past landing if timer fired early
        const now = performance.now()
        if (t0 === null || (now - t0) / 1000 < 8.1) {
          t0 = now - 8200
        }
        landed = true
        setShowHint(true)
        R.domElement.style.cursor = 'pointer'
        // Auto-unfold after 6 seconds idle if visitor has not interacted
        timers.push(
          window.setTimeout(() => {
            if (!disposed && landed && open === 0) {
              unfold()
            }
          }, 6000),
        )
      }

      // Whole landed stage / paper hit area unfolds cleanly (raycast + fallback)
      const ray = new THREE.Raycaster()
      const ndc = new THREE.Vector2()
      R.domElement.onclick = (ev: MouseEvent) => {
        if (!landed || open > 0) return
        ndc.set(
          (ev.clientX / Math.max(1, window.innerWidth)) * 2 - 1,
          1 - (ev.clientY / Math.max(1, window.innerHeight)) * 2,
        )
        ray.setFromCamera(ndc, C)
        if (ray.intersectObjects([top, low, under]).length > 0 || landed) {
          unfold()
        }
      }

      onKeyDown = (ev: KeyboardEvent) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          const tag = (ev.target as HTMLElement | null)?.tagName
          if (tag === 'BUTTON' || tag === 'A') return
          if (landed && open === 0) {
            ev.preventDefault()
            unfold()
          }
        }
      }
      window.addEventListener('keydown', onKeyDown)

      const begin = () => {
        if (t0 !== null) return
        setShowGate(false)
        const reduced = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches
        t0 = performance.now() - (reduced ? 12000 : 0)
        if (audio?.isRunning()) {
          audio.startScoreAndAmbience()
        }
        // Timed fallback: enable unfold regardless of audio/speech or rAF throttling
        timers.push(
          window.setTimeout(() => {
            markLanded()
          }, reduced ? 150 : 8000),
        )
      }
      beginRef.current = begin

      // Start automatically if audio is allowed (or muted), otherwise show the gate
      if (audio && !mutedRef.current) {
        void audio.tryResume()
        timers.push(
          window.setTimeout(() => {
            if (disposed) return
            if (audio.isRunning() || mutedRef.current) {
              begin()
            } else {
              setShowGate(true)
            }
          }, 400),
        )
      } else {
        begin()
      }

      // Pre-collect door fade materials once (zero per-frame traversal/allocations)
      const doorFadeMaterials: THREE.Material[] = []
      door.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        if (mesh.material && mesh !== slit) {
          doorFadeMaterials.push(mesh.material as THREE.Material)
        }
      })

      let lastDoorGone = -1
      let lastBentSettled = false
      const footsteps = [0.8, 1.35, 1.9, 2.4]
      const footstepKeys = ['s0', 's1', 's2', 's3']
      const shoves = [3.7, 4.7, 5.6]
      const shoveKeys = ['p0', 'p1', 'p2']

      onVisibility = () => {
        setTabHidden(document.hidden)
      }
      document.addEventListener('visibilitychange', onVisibility)

      const frame = (now: number) => {
        if (disposed) return
        if (document.hidden) {
          rafId = requestAnimationFrame(frame)
          return
        }
        const t = t0 === null ? 0 : (now - t0) / 1000

        // Exact timeline audio cues: footsteps, flap, three shoves, clank, thud (zero per-frame allocations)
        for (let i = 0; i < footsteps.length; i++) {
          cue(footstepKeys[i], footsteps[i], t, () => audio?.playFootstep(i))
        }
        cue('flap', 3.3, t, () => audio?.playFlap())
        for (let i = 0; i < shoves.length; i++) {
          cue(shoveKeys[i], shoves[i], t, () => audio?.playShove())
        }
        cue('clank', 6.45, t, () => audio?.playClank())
        cue('thud', 7.35, t, () => audio?.playThud())

        // Passer-by blocks light under slot
        glow.opacity =
          (1 - 0.92 * Math.exp(-Math.pow((t - 2.4) * 2.5, 2))) *
          (1 - ramp(t, 3.2, 3.6)) *
          (0.9 + 0.1 * Math.random())

        // Three shoves + fall + bounce
        const push =
          0.3 * ease(ramp(t, 3.7, 4.1)) +
          0.3 * ease(ramp(t, 4.7, 5.05)) +
          0.4 * ease(ramp(t, 5.6, 6.3))
        const fall = ramp(t, 6.35, 7.35)
        const g = fall * fall
        const e = ease(fall)

        // Brass flap spring motion
        flap.rotation.x =
          -1.15 * ease(ramp(t, 3.2, 3.8)) * (1 - ease(ramp(t, 6.4, 6.6))) -
          (t > 6.6
            ? Math.abs(Math.sin((t - 6.6) * 16)) *
              0.25 *
              Math.exp(-(t - 6.6) * 5)
            : 0)

        shaftMat.opacity = glow.opacity * (1 - ramp(t, 6.5, 7.6))

        const since = t - 7.35
        puff.visible = since > 0 && since < 2
        puff.scale.setScalar(1 + 0.45 * (1 - Math.exp(-Math.max(0, since) * 3)))
        puffMat.opacity = 0.7 * Math.exp(-Math.max(0, since) * 2.2)

        const o = ease(open)
        paper.visible = t > 3.6
        const bounce =
          t > 7.35
            ? Math.abs(Math.sin((t - 7.35) * 9)) * Math.exp(-(t - 7.35) * 5)
            : 0

        paper.position.set(
          0,
          mix(0, 0.02, g) + 0.93 * o,
          mix(mix(-0.9, 1.08, push), 2.6, e) + bounce * 0.25,
        )
        paper.rotation.set(
          mix(-Math.PI / 2 + 0.05, 0, e) + bounce * 0.12,
          0,
          mix(0, -0.07, e) * (1 - o) + Math.sin(fall * Math.PI) * 0.12,
        )
        clip.constant = fall > 0.15 ? 50 : -0.11
        hinge.rotation.x = mix(Math.PI - 0.025, 0, o)
        thick.visible = under.visible = open < 0.02 && fall > 0.2

        const paperMoving = (t > 3.6 && t < 7.8) || (open > 0 && open < 1)
        if (paperMoving) {
          lastBentSettled = false
          const sag =
            (1 - ramp(t, 6.35, 6.7)) *
            (1 + 0.5 * Math.sin(t * 17) * Math.exp(-Math.pow(t - 6.3, 2) * 8))
          const fl = Math.sin(fall * Math.PI)
          bend(top, 1, paper.position.z, sag, fl, t)
          bend(low, open > 0 ? 1 : -1, paper.position.z, open > 0 ? 0 : sag, fl, t)
        } else if (!lastBentSettled && t >= 7.8) {
          lastBentSettled = true
          bend(top, 1, paper.position.z, 0, 0, t)
          bend(low, open > 0 ? 1 : -1, paper.position.z, 0, 0, t)
        }

        hand.position.z =
          mix(-0.3, 0.42, ease(ramp(t, 5.5, 6.25))) -
          0.9 * ease(ramp(t, 6.3, 6.6))
        hand.visible = t > 5.4 && t < 6.7

        sx += (mx - sx) * 0.07
        sy += (my - sy) * 0.07
        const live = landed ? 1 - o : 0
        paper.rotation.x -= sy * 0.16 * live
        paper.rotation.y = sx * 0.22 * live
        lamp.position.set(sx * 3, sy * 2 + o, 4.3)
        lamp.intensity = 0.55 * ramp(t, 7.6, 8.6) * (1 - o)

        const gone = ease(ramp(t, 6.5, 7.6))
        if (gone !== lastDoorGone) {
          lastDoorGone = gone
          for (let i = 0; i < doorFadeMaterials.length; i++) {
            doorFadeMaterials[i].opacity = 1 - gone
          }
          door.visible = gone < 1
          poolMat.opacity = gone
        }

        const shake = t > 7.35 ? Math.exp(-(t - 7.35) * 8) * 0.05 : 0
        C.position.set(
          Math.sin(t * 0.4) * 0.08 * (1 - o),
          mix(mix(1.5, 1.2, ease(ramp(t, 0, 6))), 0, e) +
            Math.sin(t * 60) * shake,
          mix(mix(9.5, 7.4, ease(ramp(t, 0, 6))), 8.4, e) + o * 0.4,
        )
        C.lookAt(0, 0, mix(0, 2.4, e))

        motes.rotation.y = Math.sin(t * 0.1) * 0.15
        motes.position.y = -((t * 0.03) % 1)

        if (!landed && t > 8) {
          markLanded()
        }
        if (open > 0 && open < 1) {
          open = Math.min(1, (now - openAt) / 1200)
        }

        R.render(S, C)
        rafId = requestAnimationFrame(frame)
      }
      rafId = requestAnimationFrame(frame)
    }

    const fontsReady = document.fonts
      ? Promise.race([
          Promise.all([
            document.fonts.load('40px UnifrakturMaguntia'),
            document.fonts.load('bold 40px "Old Standard TT"'),
          ]),
          new Promise((r) => window.setTimeout(r, 2500)),
        ])
      : Promise.resolve()

    void fontsReady.then(initScene).catch(() => completeRef.current())

    return () => {
      disposed = true
      cancelAnimationFrame(rafId)
      for (const id of timers) window.clearTimeout(id)
      if (onResize) window.removeEventListener('resize', onResize)
      if (onPointerMove) window.removeEventListener('pointermove', onPointerMove)
      if (onKeyDown) window.removeEventListener('keydown', onKeyDown)
      if (onVisibility) document.removeEventListener('visibilitychange', onVisibility)
      audioRef.current?.dispose()
      audioRef.current = null
      if (renderer) {
        renderer.dispose()
        if (renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement)
        }
      }
    }
  }, [])

  return (
    <div
      className="door-intro-root"
      role="region"
      aria-label="The Rozgar Times delivery intro"
    >
      <div ref={hostRef} className="door-intro-canvas-host" />
      <div className="door-intro-vignette" aria-hidden="true" />
      <canvas
        ref={grainRef}
        className={`door-intro-grain ${tabHidden ? 'door-intro-grain-paused' : ''}`}
        aria-hidden="true"
      />
      <div className="door-intro-bar door-intro-bar-top" aria-hidden="true" />
      <div
        className="door-intro-bar door-intro-bar-bottom"
        aria-hidden="true"
      />

      <button
        type="button"
        className={`door-intro-hint ${showHint ? 'door-intro-hint-visible' : ''}`}
        onClick={() => unfoldRef.current?.()}
        disabled={!showHint}
        aria-live="polite"
      >
        Unfold your paper
      </button>

      <button
        type="button"
        className="door-intro-ctl door-intro-ctl-sound"
        onClick={onToggleMute}
        aria-pressed={muted}
      >
        {muted ? 'Unmute' : 'Mute'}
      </button>
      <button
        type="button"
        className="door-intro-ctl door-intro-ctl-skip"
        onClick={onComplete}
      >
        Skip intro
      </button>

      <div
        className={`door-intro-white ${showWhite ? 'door-intro-white-visible' : ''}`}
        aria-hidden="true"
      />

      {showGate && (
        <button
          type="button"
          className="door-intro-gate"
          onClick={handleGateClick}
        >
          <span className="door-intro-gate-main">Tap to wait by the door</span>
          <span className="door-intro-gate-sub">
            Audio starts after your tap
          </span>
        </button>
      )}
    </div>
  )
}
