/**
 * Smooth, stutter-free Web Audio score & physical foley for DoorIntro:
 * - AudioContext with latencyHint: 'playback'
 * - Precomputed & cached hall impulse response
 * - Reused noise buffers (zero allocations during playback cues)
 * - Active voice cap + shared vibrato LFO per string chord
 */

export interface IntroAudioEngine {
  tryResume: () => Promise<boolean>
  isRunning: () => boolean
  setMuted: (muted: boolean) => void
  startScoreAndAmbience: () => void
  playFootstep: (index: number) => void
  playFlap: () => void
  playShove: () => void
  playClank: () => void
  playThud: () => void
  playUnfoldFinale: () => void
  dispose: () => void
}

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const DESKTOP_MAX_VOICES = 28
const MOBILE_MAX_VOICES = 12

function isMobileAudioEnv(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.innerWidth <= 768 ||
    (typeof navigator !== 'undefined' &&
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent))
  )
}

// Precomputed IR samples cached once per sampleRate + mode
let cachedIrKey = ''
let cachedIrL: Float32Array | null = null
let cachedIrR: Float32Array | null = null

function getHallImpulseData(
  sampleRate: number,
  mobile: boolean,
): {
  left: Float32Array
  right: Float32Array
} {
  const key = `${sampleRate}:${mobile ? 'm' : 'd'}`
  if (cachedIrKey === key && cachedIrL && cachedIrR) {
    return { left: cachedIrL, right: cachedIrR }
  }
  const sec = mobile ? 1.1 : 2.4
  const len = (sampleRate * sec) | 0
  const left = new Float32Array(len)
  const right = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const env = Math.pow(1 - i / len, 3)
    left[i] = (Math.random() * 2 - 1) * env
    right[i] = (Math.random() * 2 - 1) * env
  }
  cachedIrKey = key
  cachedIrL = left
  cachedIrR = right
  return { left, right }
}

export function createIntroAudio(
  initialMuted: boolean,
): IntroAudioEngine | null {
  if (typeof window === 'undefined') return null
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!AC) return null

  let ac: AudioContext
  try {
    ac = new AC({ latencyHint: 'playback' })
  } catch {
    try {
      ac = new AC()
    } catch {
      return null
    }
  }

  const out = ac.createDynamicsCompressor()
  const master = ac.createGain()
  master.gain.value = initialMuted ? 0 : 1
  master.connect(out)
  out.connect(ac.destination)

  const mobileMode = isMobileAudioEnv()

  // Build convolver from cached IR arrays (precomputed once; shorter IR on mobile to prevent DSP stutter)
  const hall = ac.createConvolver()
  const wet = ac.createGain()
  const irData = getHallImpulseData(ac.sampleRate, mobileMode)
  const irBuf = ac.createBuffer(2, irData.left.length, ac.sampleRate)
  irBuf.copyToChannel(irData.left as Float32Array<ArrayBuffer>, 0)
  irBuf.copyToChannel(irData.right as Float32Array<ArrayBuffer>, 1)
  hall.buffer = irBuf
  wet.gain.value = 0.38
  hall.connect(wet)
  wet.connect(master)

  // Pre-allocated reusable noise buffers (zero runtime allocations in frame cues)
  const whiteLen = (ac.sampleRate * 1.2) | 0
  const whiteBuf = ac.createBuffer(1, whiteLen, ac.sampleRate)
  {
    const d = whiteBuf.getChannelData(0)
    for (let i = 0; i < whiteLen; i++) {
      d[i] = Math.random() * 2 - 1
    }
  }

  const brownLen = (ac.sampleRate * 4) | 0
  const brownBuf = ac.createBuffer(1, brownLen, ac.sampleRate)
  {
    const d = brownBuf.getChannelData(0)
    let l = 0
    for (let i = 0; i < brownLen; i++) {
      l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02
      d[i] = l * 3.5
    }
  }

  let ambienceSrc: AudioBufferSourceNode | null = null
  let scoreStarted = false
  let disposed = false
  let activeVoices = 0
  const maxActiveVoices = mobileMode ? MOBILE_MAX_VOICES : DESKTOP_MAX_VOICES
  const cueLookahead = mobileMode ? 0.06 : 0.015

  const trackVoice = (node: AudioScheduledSourceNode) => {
    activeVoices++
    node.onended = () => {
      activeVoices = Math.max(0, activeVoices - 1)
    }
  }

  const tone = (
    f: number,
    end: number,
    dur: number,
    v: number,
    type: OscillatorType = 'sine',
  ) => {
    if (disposed || ac.state !== 'running' || activeVoices >= maxActiveVoices) {
      return
    }
    const o = ac.createOscillator()
    const g = ac.createGain()
    const n = ac.currentTime + cueLookahead
    o.type = type
    o.frequency.setValueAtTime(f, n)
    o.frequency.exponentialRampToValueAtTime(Math.max(1, end), n + dur)
    g.gain.setValueAtTime(v, n)
    g.gain.exponentialRampToValueAtTime(0.001, n + dur)
    o.connect(g)
    g.connect(master)
    trackVoice(o)
    o.start(n)
    o.stop(n + dur + 0.02)
  }

  const noise = (
    dur: number,
    freq: number,
    vol: number,
    type: BiquadFilterType = 'lowpass',
  ) => {
    if (disposed || ac.state !== 'running' || activeVoices >= maxActiveVoices) {
      return
    }
    const n = ac.currentTime + cueLookahead
    const s = ac.createBufferSource()
    s.buffer = whiteBuf
    s.loop = true
    const f = ac.createBiquadFilter()
    const g = ac.createGain()
    f.type = type
    f.frequency.value = freq
    g.gain.setValueAtTime(vol, n)
    g.gain.exponentialRampToValueAtTime(0.001, n + dur)
    s.connect(f)
    f.connect(g)
    g.connect(master)
    trackVoice(s)
    s.start(n)
    s.stop(n + dur + 0.02)
  }

  const voice = (
    type: OscillatorType,
    freq: number,
    when: number,
    peak: number,
    attack: number,
    hold: number,
    release: number,
    cut: number,
    detune = 0,
    vibratoNode?: GainNode,
  ) => {
    if (disposed || activeVoices >= maxActiveVoices) return
    const o = ac.createOscillator()
    const f = ac.createBiquadFilter()
    const g = ac.createGain()
    const end = when + attack + hold + release
    o.type = type
    o.frequency.value = freq
    o.detune.value = detune
    f.type = 'lowpass'
    f.frequency.value = cut
    g.gain.setValueAtTime(0.0001, when)
    g.gain.linearRampToValueAtTime(peak, when + attack)
    g.gain.setValueAtTime(peak, when + attack + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, end)
    o.connect(f)
    f.connect(g)
    g.connect(master)
    g.connect(hall)
    if (vibratoNode) {
      vibratoNode.connect(o.detune)
    }
    trackVoice(o)
    o.start(when)
    o.stop(end + 0.02)
  }

  const pianoHarmonics = mobileMode
    ? ([
        [1, 1, 2.6],
        [2, 0.35, 1.4],
      ] as const)
    : ([
        [1, 1, 3.0],
        [2, 0.35, 1.7],
        [3, 0.14, 1.0],
      ] as const)

  const piano = (m: number, when: number, v: number) => {
    for (let i = 0; i < pianoHarmonics.length; i++) {
      const [h, a, len] = pianoHarmonics[i]
      voice(
        'sine',
        hz(m) * h * (1 + h * h * 0.0004),
        when,
        v * a,
        0.006,
        0,
        len,
        5600,
      )
    }
  }

  const strings = (notes: number[], when: number, dur: number, v: number) => {
    if (disposed) return
    const end = when + dur + 0.7
    // Single shared vibrato LFO for the whole string chord
    const lfo = ac.createOscillator()
    const depth = ac.createGain()
    lfo.frequency.value = 5.2
    depth.gain.value = 7
    lfo.connect(depth)
    lfo.start(when)
    lfo.stop(end)

    notes.forEach((m) =>
      [-8, 8].forEach((d) =>
        voice(
          'sawtooth',
          hz(m),
          when,
          v,
          dur * 0.45,
          dur * 0.25,
          dur * 0.3 + 0.55,
          1100,
          d,
          depth,
        ),
      ),
    )
  }

  const startAmbience = () => {
    if (ambienceSrc || disposed || ac.state !== 'running') return
    const n = ac.createBufferSource()
    const g = ac.createGain()
    n.buffer = brownBuf
    n.loop = true
    g.gain.value = 0.05
    n.connect(g)
    g.connect(master)
    n.start()
    ambienceSrc = n
  }

  const startScore = () => {
    if (scoreStarted || disposed || ac.state !== 'running') return
    scoreStarted = true
    // Schedule cleanly ahead of WebGL frames
    const n = ac.currentTime + 0.12
    strings([38, 45], n, 6.6, 0.028)
    ;(
      [
        [74, 0.5],
        [69, 1.6],
        [77, 2.7],
        [76, 3.4],
      ] as const
    ).forEach(([m, t]) => piano(m, n + t, 0.11))
    strings([50, 57, 62, 65], n + 3.5, 1.5, 0.016)
    strings([46, 58, 65, 69], n + 4.6, 1.5, 0.02)
    strings([45, 57, 64, 73], n + 5.5, 1.6, 0.027)
    ;[38, 50, 62, 65, 69, 74].forEach((m, i) =>
      piano(m, n + 7.35 + i * 0.025, 0.13),
    )
    strings([38, 50, 57, 65], n + 7.4, 6, 0.022)
    ;(
      [
        [77, 8.4],
        [76, 9.1],
        [74, 9.8],
        [69, 10.6],
        [70, 11.8],
        [74, 12.5],
        [73, 13.4],
        [74, 14.8],
      ] as const
    ).forEach(([m, t]) => piano(m, n + t, 0.1))
    strings([46, 53, 62], n + 11.4, 3.4, 0.018)
    strings([45, 52, 61], n + 13.3, 3, 0.018)
    strings([38, 50, 57, 62], n + 15, 8, 0.02)
  }

  return {
    tryResume: async () => {
      if (disposed) return false
      try {
        if (ac.state === 'suspended') await ac.resume()
        return ac.state === 'running'
      } catch {
        return false
      }
    },
    isRunning: () => !disposed && ac.state === 'running',
    setMuted: (muted: boolean) => {
      if (disposed) return
      const now = ac.currentTime
      master.gain.cancelScheduledValues(now)
      master.gain.setTargetAtTime(muted ? 0 : 1, now, 0.04)
    },
    startScoreAndAmbience: () => {
      if (disposed || ac.state !== 'running') return
      startAmbience()
      startScore()
    },
    playFootstep: (i: number) => {
      tone(95, 40, 0.22, 0.25 + i * 0.12)
      noise(0.09, 900, 0.12 + i * 0.05)
    },
    playFlap: () => {
      tone(320, 720, 0.3, 0.05, 'sawtooth')
      noise(0.12, 2500, 0.35, 'bandpass')
    },
    playShove: () => {
      noise(0.45, 1800, 0.35, 'bandpass')
      noise(0.3, 5000, 0.12, 'highpass')
      tone(110, 60, 0.15, 0.2)
    },
    playClank: () => {
      noise(0.12, 3200, 0.5, 'bandpass')
      ;[820, 1370, 2210].forEach((f) => tone(f, f * 0.98, 0.7, 0.08))
    },
    playThud: () => {
      tone(120, 30, 0.6, 0.9)
      noise(0.5, 500, 0.9)
    },
    playUnfoldFinale: () => {
      if (disposed || ac.state !== 'running') return
      noise(0.9, 1500, 0.5, 'bandpass')
      const n = ac.currentTime + 0.02
      ;[50, 57, 62, 66, 69, 74, 78, 81].forEach((m, i) =>
        piano(m, n + i * 0.09, 0.12),
      )
      strings([38, 50, 62, 66, 69], n, 3.2, 0.03)
    },
    dispose: () => {
      disposed = true
      try {
        ambienceSrc?.stop()
      } catch {
        // ignore
      }
      try {
        void ac.close()
      } catch {
        // ignore
      }
    },
  }
}
