const STORAGE_KEY = 'rozgar_wrapped_muted'
const MASTER_GAIN = 0.42

let audioCtx: AudioContext | null = null
let masterOut: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null
let hasUserInteracted = false
let mutedCache: boolean | null = null

function readStoredMuted(): boolean {
  if (mutedCache !== null) return mutedCache
  try {
    mutedCache = window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    mutedCache = false
  }
  return mutedCache
}

export function isSoundMuted(): boolean {
  return readStoredMuted()
}

export function setSoundMuted(muted: boolean): boolean {
  mutedCache = muted
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0')
  } catch {
    // Ignore storage errors
  }
  return muted
}

function getOrCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      if (!Ctor) return null
      audioCtx = new Ctor()

      const compressor = audioCtx.createDynamicsCompressor()
      compressor.threshold.value = -10
      compressor.knee.value = 12
      compressor.ratio.value = 4
      compressor.attack.value = 0.004
      compressor.release.value = 0.12

      masterOut = audioCtx.createGain()
      masterOut.gain.value = MASTER_GAIN
      masterOut.connect(compressor)
      compressor.connect(audioCtx.destination)

      const bufferSize = Math.floor(audioCtx.sampleRate * 0.5)
      noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1
      }
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume()
    }
    return audioCtx
  } catch {
    return null
  }
}

export function unlockAudio(): void {
  hasUserInteracted = true
  if (readStoredMuted()) return
  getOrCreateContext()
}

function readyNodes(): { ctx: AudioContext; out: GainNode } | null {
  if (!hasUserInteracted || readStoredMuted()) return null
  const ctx = getOrCreateContext()
  if (!ctx || !masterOut || ctx.state !== 'running') return null
  return { ctx, out: masterOut }
}

function playPitchDrop(
  ctx: AudioContext,
  out: GainNode,
  startOffset: number,
  duration: number,
  freqStart: number,
  freqEnd: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
): void {
  const now = ctx.currentTime + startOffset
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = type
  osc.frequency.setValueAtTime(freqStart, now)
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(24, freqEnd),
      now + duration,
    )
  }

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc.connect(gain)
  gain.connect(out)

  osc.start(now)
  osc.stop(now + duration + 0.015)
}

function playFilteredNoise(
  ctx: AudioContext,
  out: GainNode,
  startOffset: number,
  duration: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  q: number,
  gainPeak: number,
): void {
  if (!noiseBuffer) return
  const now = ctx.currentTime + startOffset
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer

  const filter = ctx.createBiquadFilter()
  filter.type = filterType
  filter.Q.value = q
  filter.frequency.setValueAtTime(freqStart, now)
  if (freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      now + duration,
    )
  }

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  src.connect(filter)
  filter.connect(gain)
  gain.connect(out)

  src.start(now)
  src.stop(now + duration + 0.02)
}

/** a) Card advance: deep sub thump (110Hz -> 45Hz, 180ms) + soft filtered paper whoosh */
export function playCardNext(): void {
  try {
    unlockAudio()
    const nodes = readyNodes()
    if (!nodes) return
    playPitchDrop(nodes.ctx, nodes.out, 0, 0.18, 110, 45, 0.85, 'sine')
    playFilteredNoise(
      nodes.ctx,
      nodes.out,
      0.01,
      0.16,
      'bandpass',
      650,
      1450,
      1.1,
      0.24,
    )
  } catch {
    // Non-blocking
  }
}

/** b) Card back: lower, shorter thump + reversed whoosh feel */
export function playCardBack(): void {
  try {
    unlockAudio()
    const nodes = readyNodes()
    if (!nodes) return
    playPitchDrop(nodes.ctx, nodes.out, 0, 0.135, 88, 42, 0.65, 'sine')
    playFilteredNoise(
      nodes.ctx,
      nodes.out,
      0,
      0.13,
      'bandpass',
      1350,
      520,
      1.2,
      0.2,
    )
  } catch {
    // Non-blocking
  }
}

/** c) Share arrival with confetti: stamp thud (lowpass noise + 55Hz body) + detuned low cinematic hit (<900ms) */
export function playShareCelebration(): void {
  try {
    const nodes = readyNodes()
    if (!nodes) return
    const { ctx, out } = nodes

    // Heavy stamp thud
    playFilteredNoise(ctx, out, 0, 0.14, 'lowpass', 280, 110, 0.9, 0.72)
    playPitchDrop(ctx, out, 0, 0.22, 68, 48, 0.9, 'sine')

    // Low cinematic detuned hit
    playPitchDrop(ctx, out, 0.12, 0.72, 110, 108, 0.42, 'triangle')
    playPitchDrop(ctx, out, 0.12, 0.74, 112.4, 110.2, 0.38, 'triangle')
    playPitchDrop(ctx, out, 0.12, 0.68, 55, 54, 0.55, 'sine')
  } catch {
    // Non-blocking
  }
}

/** d) Letter typing: heavy mechanical typewriter clack */
export function playTypingTick(): void {
  try {
    const nodes = readyNodes()
    if (!nodes) return
    const { ctx, out } = nodes
    playFilteredNoise(ctx, out, 0, 0.026, 'bandpass', 1800, 1100, 1.8, 0.32)
    playPitchDrop(ctx, out, 0, 0.032, 175, 82, 0.26, 'triangle')
  } catch {
    // Non-blocking
  }
}

/** d2) Soft metallic carriage return bell ding when typing completes */
export function playCarriageBell(): void {
  try {
    const nodes = readyNodes()
    if (!nodes) return
    const { ctx, out } = nodes
    playPitchDrop(ctx, out, 0, 0.42, 2240, 2235, 0.18, 'sine')
    playPitchDrop(ctx, out, 0, 0.28, 4510, 4500, 0.07, 'sine')
  } catch {
    // Non-blocking
  }
}

/** e) Generate success: printing press roll into warm low two-note hit */
export function playDeckOpenChime(): void {
  try {
    const nodes = readyNodes()
    if (!nodes) return
    const { ctx, out } = nodes
    playFilteredNoise(ctx, out, 0, 0.18, 'lowpass', 240, 520, 0.8, 0.34)
    playPitchDrop(ctx, out, 0.14, 0.32, 146.83, 146.83, 0.55, 'triangle') // D3
    playPitchDrop(ctx, out, 0.28, 0.44, 220, 219, 0.6, 'triangle') // A3
    playPitchDrop(ctx, out, 0.28, 0.46, 110, 109.5, 0.45, 'sine') // A2 body
  } catch {
    // Non-blocking
  }
}

/** f) Primary buttons: solid mechanical thunk */
export function playButtonClick(): void {
  try {
    unlockAudio()
    const nodes = readyNodes()
    if (!nodes) return
    const { ctx, out } = nodes
    playPitchDrop(ctx, out, 0, 0.075, 148, 58, 0.68, 'sine')
    playFilteredNoise(ctx, out, 0, 0.03, 'bandpass', 950, 500, 1.4, 0.24)
  } catch {
    // Non-blocking
  }
}

/** g) Copy success: small stamp thud */
export function playCopyBlip(): void {
  try {
    unlockAudio()
    const nodes = readyNodes()
    if (!nodes) return
    const { ctx, out } = nodes
    playPitchDrop(ctx, out, 0, 0.11, 96, 48, 0.72, 'sine')
    playFilteredNoise(ctx, out, 0, 0.08, 'lowpass', 320, 140, 0.9, 0.42)
  } catch {
    // Non-blocking
  }
}

/** Fountain pen nib scratching across newsprint paper */
export function playPenScratch(sec = 1.1): void {
  try {
    const nodes = readyNodes()
    if (!nodes) return
    const { ctx, out } = nodes
    const len = Math.max(1, Math.floor(ctx.sampleRate * Math.min(2.2, sec)))
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const ch = buf.getChannelData(0)
    for (let n = 0; n < len; n++) {
      ch[n] =
        (Math.random() - 0.5) *
        0.16 *
        Math.abs(Math.sin(n / 900) * Math.sin(n / 2300))
    }
    const src = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 2500
    src.buffer = buf
    src.connect(filter)
    filter.connect(out)
    src.start()
  } catch {
    // Non-blocking
  }
}

/** Soft paper whoosh on camera flights */
export function playPaperWhoosh(): void {
  try {
    const nodes = readyNodes()
    if (!nodes) return
    playFilteredNoise(
      nodes.ctx,
      nodes.out,
      0,
      0.24,
      'bandpass',
      480,
      1150,
      1.0,
      0.18,
    )
  } catch {
    // Non-blocking
  }
}

/** Heavy red rubber stamp thud */
export function playStampThud(): void {
  try {
    const nodes = readyNodes()
    if (!nodes) return
    const { ctx, out } = nodes
    playPitchDrop(ctx, out, 0, 0.36, 130, 35, 0.95, 'sine')
    playFilteredNoise(ctx, out, 0, 0.14, 'lowpass', 260, 100, 0.9, 0.65)
  } catch {
    // Non-blocking
  }
}
