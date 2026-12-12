const STORAGE_KEY = 'rozgar_wrapped_muted'
const MASTER_GAIN = 0.16

let audioCtx: AudioContext | null = null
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

function readyContext(): AudioContext | null {
  if (!hasUserInteracted || readStoredMuted()) return null
  const ctx = getOrCreateContext()
  if (!ctx || ctx.state !== 'running') return null
  return ctx
}

function playTone(
  ctx: AudioContext,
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
      Math.max(40, freqEnd),
      now + duration,
    )
  }

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak * MASTER_GAIN, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + duration + 0.01)
}

/** a) Card advance: soft rising pop, under 150ms */
export function playCardNext(): void {
  try {
    unlockAudio()
    const ctx = readyContext()
    if (!ctx) return
    playTone(ctx, 0, 0.11, 320, 520, 0.55, 'triangle')
  } catch {
    // Non-blocking
  }
}

/** b) Card back: lower, quieter version */
export function playCardBack(): void {
  try {
    unlockAudio()
    const ctx = readyContext()
    if (!ctx) return
    playTone(ctx, 0, 0.095, 290, 210, 0.36, 'triangle')
  } catch {
    // Non-blocking
  }
}

/** c) Share card arrival with confetti: bright pop + sparkle arpeggio, under 600ms */
export function playShareCelebration(): void {
  try {
    const ctx = readyContext()
    if (!ctx) return
    playTone(ctx, 0, 0.12, 260, 640, 0.65, 'triangle')
    const notes = [523.25, 659.25, 783.99, 1046.5] // C5, E5, G5, C6
    notes.forEach((freq, i) => {
      playTone(ctx, 0.07 + i * 0.075, 0.22, freq, freq * 1.01, 0.42, 'sine')
    })
  } catch {
    // Non-blocking
  }
}

/** d) Letter typing: very soft tick every few characters */
export function playTypingTick(): void {
  try {
    const ctx = readyContext()
    if (!ctx) return
    playTone(ctx, 0, 0.022, 920, 680, 0.14, 'sine')
  } catch {
    // Non-blocking
  }
}

/** e) Generate success / deck opens: warm two-note chime */
export function playDeckOpenChime(): void {
  try {
    const ctx = readyContext()
    if (!ctx) return
    playTone(ctx, 0, 0.22, 587.33, 587.33, 0.48, 'sine') // D5
    playTone(ctx, 0.13, 0.3, 880, 880, 0.52, 'sine') // A5
  } catch {
    // Non-blocking
  }
}

/** f) Button taps on Make your own, Download, Copy: tiny click */
export function playButtonClick(): void {
  try {
    unlockAudio()
    const ctx = readyContext()
    if (!ctx) return
    playTone(ctx, 0, 0.04, 620, 420, 0.38, 'triangle')
  } catch {
    // Non-blocking
  }
}

/** g) Copy success: small confirmation blip */
export function playCopyBlip(): void {
  try {
    unlockAudio()
    const ctx = readyContext()
    if (!ctx) return
    playTone(ctx, 0, 0.11, 660, 990, 0.48, 'sine')
  } catch {
    // Non-blocking
  }
}
