import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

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

  // Three broadsheet columns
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

  // Newsprint grain specks
  for (let i = 0; i < 9000; i++) {
    x.globalAlpha = 0.07
    x.fillRect(Math.random() * W, Math.random() * H, 2, 2)
  }
  x.globalAlpha = 1
}

export default function DoorIntro({
  muted,
  onToggleMute,
  onComplete,
}: DoorIntroProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const grainRef = useRef<HTMLCanvasElement | null>(null)
  const [showHint] = useState(false)
  const [showWhite] = useState(false)
  const [showGate] = useState(false)

  // Animated film grain canvas (exact 320x320 noise from reference)
  useEffect(() => {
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

  // Build exact Three.js door + brass slot + folded newspaper + lighting scene
  useEffect(() => {
    let disposed = false
    let rafId = 0
    let renderer: THREE.WebGLRenderer | null = null
    let onResize: (() => void) | null = null

    const initScene = () => {
      if (disposed || !hostRef.current) return
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true })
      } catch {
        onComplete()
        return
      }

      const R = renderer
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      R.localClippingEnabled = true
      R.shadowMap.enabled = true
      R.toneMapping = THREE.ACESFilmicToneMapping
      R.toneMappingExposure = 1.2
      R.shadowMap.type = THREE.PCFSoftShadowMap
      hostRef.current.appendChild(R.domElement)

      const S = new THREE.Scene()
      const C = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
      C.position.set(0, 1.5, 9.5)
      C.lookAt(0, 0, 0)

      onResize = () => {
        if (!renderer) return
        renderer.setSize(window.innerWidth, window.innerHeight)
        const a = window.innerWidth / Math.max(1, window.innerHeight)
        C.aspect = a
        C.fov = a < 1 ? (2 * Math.atan(0.27 / a) * 180) / Math.PI : 40
        C.updateProjectionMatrix()
      }
      window.addEventListener('resize', onResize)
      onResize()

      // Lighting
      S.add(new THREE.AmbientLight(0xffffff, 0.28))
      const key = new THREE.SpotLight(0xffffff, 1.15, 30, 0.55, 0.8)
      key.position.set(-3, 4, 7)
      key.castShadow = true
      key.shadow.mapSize.set(1024, 1024)
      S.add(key)

      // Dark wooden door with brass LETTERS slot, screws, trim, light slit, flap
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
      box(3, 0.035, 0.01, glow, 0, -0.145, 0.07)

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
      paper.visible = false
      S.add(paper)

      const sheet = (t: THREE.Texture, p: THREE.Object3D) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.867, 20, 24), pm(t))
        m.castShadow = true
        p.add(m)
        return m
      }
      sheet(half(0.5), paper)
      const hinge = new THREE.Group()
      hinge.position.y = -0.933
      paper.add(hinge)
      const low = sheet(half(0), hinge)
      low.position.y = -0.933
      hinge.rotation.x = Math.PI - 0.025
      box(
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

      // Gloved leather fingers pushing paper through slot
      const leather = mat(0x2b2b2b, {
        roughness: 0.42,
        clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.11)],
      })
      const hand = new THREE.Group()
      hand.visible = false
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
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 16), leather)
        tip.position.set(fx, 0.09, fl)
        hand.add(tip)
      }

      // Dust motes, light shaft, radial light pool, dust puff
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

      const shaft = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 2.6),
        new THREE.MeshBasicMaterial({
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
        }),
      )
      shaft.position.set(0, -1.45, 0.1)
      S.add(shaft)

      const renderLoop = (now: number) => {
        if (disposed) return
        const t = now / 1000
        motes.rotation.y = Math.sin(t * 0.1) * 0.15
        motes.position.y = -((t * 0.03) % 1)
        R.render(S, C)
        rafId = requestAnimationFrame(renderLoop)
      }
      rafId = requestAnimationFrame(renderLoop)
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

    void fontsReady.then(initScene).catch(() => onComplete())

    return () => {
      disposed = true
      cancelAnimationFrame(rafId)
      if (onResize) window.removeEventListener('resize', onResize)
      if (renderer) {
        renderer.dispose()
        if (renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement)
        }
      }
    }
  }, [onComplete])

  return (
    <div
      className="door-intro-root"
      role="region"
      aria-label="The Rozgar Times delivery intro"
    >
      <div ref={hostRef} className="door-intro-canvas-host" />
      <div className="door-intro-vignette" aria-hidden="true" />
      <canvas ref={grainRef} className="door-intro-grain" aria-hidden="true" />
      <div className="door-intro-bar door-intro-bar-top" aria-hidden="true" />
      <div
        className="door-intro-bar door-intro-bar-bottom"
        aria-hidden="true"
      />

      <div
        className={`door-intro-hint ${showHint ? 'door-intro-hint-visible' : ''}`}
        role="status"
      >
        Unfold your paper
      </div>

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
        <button type="button" className="door-intro-gate" onClick={onComplete}>
          Tap to wait by the door
        </button>
      )}
    </div>
  )
}
