const STORAGE_KEY = 'rozgar_wrapped_muted'
const MASTER_GAIN = 0.68

let audioCtx: AudioContext | null = null
let masterOut: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null
let hasUserInteracted = false
let mutedCache: boolean | null = null

function readStoredMuted(): boolean {
  if (mutedCache !== null) return mutedCache
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    // Default sound OFF until explicitly enabled by the visitor
    mutedCache = raw === null ? true : raw === '1'
  } catch {
    mutedCache = true
  }
  return mutedCache
}

export function isSoundMuted(): boolean {
  return readStoredMuted()
}

let ambienceGain: GainNode | null = null
let ambienceNoiseSource: AudioBufferSourceNode | null = null
let ambienceTimer: number | null = null
let ambienceStep = 0
let ambienceDesired = false
let nextBeatTime = 0

// Newspaper morning mood (D minor / F major): slow, emotional, 8-bar seamless loop
const PIANO_BASS_HZ = [
  73.42, // D2
  110.0, // A2
  58.27, // Bb1
  87.31, // F2
  65.41, // C2
  98.0, // G2
  73.42, // D2
  82.41, // E2
]
const PIANO_MELODY_HZ = [
  293.66, // D4
  349.23, // F4
  329.63, // E4
  261.63, // C4
  293.66, // D4
  392.0, // G4
  349.23, // F4
  329.63, // E4
]
const VIOLIN_LINE_HZ = [
  440.0, // A4
  0,
  349.23, // F4
  0,
  392.0, // G4
  0,
  329.63, // E4
  0,
]

function scheduleFeltPianoNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  velocity: number,
): void {
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(Math.min(1400, freq * 3.8), startAt)
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(220, freq * 1.4),
    startAt + duration * 0.85,
  )

  const env = ctx.createGain()
  env.gain.setValueAtTime(0.0001, startAt)
  env.gain.linearRampToValueAtTime(velocity, startAt + 0.022)
  env.gain.exponentialRampToValueAtTime(velocity * 0.42, startAt + 0.55)
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)

  const fund = ctx.createOscillator()
  fund.type = 'triangle'
  fund.frequency.setValueAtTime(freq, startAt)

  const harmonic2 = ctx.createOscillator()
  harmonic2.type = 'sine'
  harmonic2.frequency.setValueAtTime(freq * 2, startAt)
  const h2Gain = ctx.createGain()
  h2Gain.gain.setValueAtTime(0.32, startAt)

  const harmonic3 = ctx.createOscillator()
  harmonic3.type = 'sine'
  harmonic3.frequency.setValueAtTime(freq * 3, startAt)
  const h3Gain = ctx.createGain()
  h3Gain.gain.setValueAtTime(0.08, startAt)

  fund.connect(filter)
  harmonic2.connect(h2Gain)
  h2Gain.connect(filter)
  harmonic3.connect(h3Gain)
  h3Gain.connect(filter)
  filter.connect(env)
  env.connect(dest)

  fund.start(startAt)
  harmonic2.start(startAt)
  harmonic3.start(startAt)
  fund.stop(startAt + duration + 0.06)
  harmonic2.stop(startAt + duration + 0.06)
  harmonic3.stop(startAt + duration + 0.06)
}

function scheduleWarmViolinNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  velocity: number,
): void {
  const oscA = ctx.createOscillator()
  const oscB = ctx.createOscillator()
  oscA.type = 'sawtooth'
  oscB.type = 'sawtooth'
  oscA.frequency.setValueAtTime(freq, startAt)
  oscB.frequency.setValueAtTime(freq, startAt)
  oscA.detune.setValueAtTime(-4, startAt)
  oscB.detune.setValueAtTime(4, startAt)

  // Gentle vibrato LFO
  const lfo = ctx.createOscillator()
  const lfoGain = ctx.createGain()
  lfo.frequency.setValueAtTime(5.1, startAt)
  lfoGain.gain.setValueAtTime(7, startAt)
  lfo.connect(lfoGain)
  lfoGain.connect(oscA.detune)
  lfoGain.connect(oscB.detune)

  const bodyFilter = ctx.createBiquadFilter()
  bodyFilter.type = 'lowpass'
  bodyFilter.frequency.setValueAtTime(980, startAt)
  bodyFilter.Q.setValueAtTime(0.9, startAt)

  const warmthFilter = ctx.createBiquadFilter()
  warmthFilter.type = 'highpass'
  warmthFilter.frequency.setValueAtTime(220, startAt)

  const env = ctx.createGain()
  env.gain.setValueAtTime(0.0001, startAt)
  env.gain.linearRampToValueAtTime(velocity, startAt + 0.55)
  env.gain.setValueAtTime(velocity * 0.9, startAt + duration - 0.7)
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)

  oscA.connect(bodyFilter)
  oscB.connect(bodyFilter)
  bodyFilter.connect(warmthFilter)
  warmthFilter.connect(env)
  env.connect(dest)

  lfo.start(startAt)
  oscA.start(startAt)
  oscB.start(startAt)
  lfo.stop(startAt + duration + 0.08)
  oscA.stop(startAt + duration + 0.08)
  oscB.stop(startAt + duration + 0.08)
}

function scheduleMusicStep(
  ctx: AudioContext,
  pianoBus: GainNode,
  violinBus: GainNode,
  step: number,
  when: number,
): void {
  const idx = step % PIANO_MELODY_HZ.length
  const bassFreq = PIANO_BASS_HZ[idx]
  const melFreq = PIANO_MELODY_HZ[idx]
  const violinFreq = VIOLIN_LINE_HZ[idx]

  // Felt piano left-hand bass + right-hand melody
  scheduleFeltPianoNote(ctx, pianoBus, bassFreq, when, 2.5, 0.42)
  scheduleFeltPianoNote(ctx, pianoBus, melFreq, when + 0.35, 2.1, 0.36)

  // Warm violin counter-melody sustaining smoothly under the piano
  if (violinFreq > 0) {
    scheduleWarmViolinNote(ctx, violinBus, violinFreq, when + 0.25, 3.6, 0.32)
  }
}

function teardownAmbienceNodes(fadeSeconds: number): void {
  if (ambienceTimer !== null) {
    window.clearInterval(ambienceTimer)
    ambienceTimer = null
  }
  const g = ambienceGain
  const src = ambienceNoiseSource
  ambienceGain = null
  ambienceNoiseSource = null

  if (!g) return
  try {
    const ctx = audioCtx
    if (ctx && fadeSeconds > 0) {
      const now = ctx.currentTime
      g.gain.cancelScheduledValues(now)
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now)
      g.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds)
      window.setTimeout(() => {
        try {
          src?.stop()
        } catch {
          // ignore
        }
        try {
          g.disconnect()
        } catch {
          // ignore
        }
      }, Math.ceil(fadeSeconds * 1000) + 60)
    } else {
      src?.stop()
      g.disconnect()
    }
  } catch {
    // ignore Web Audio cleanup errors
  }
}

function beginAmbienceIfReady(delaySec = 0): void {
  if (!ambienceDesired || !hasUserInteracted || readStoredMuted()) return
  if (ambienceGain) return

  try {
    const ctx = getOrCreateContext()
    if (!ctx || !masterOut) return
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (ambienceDesired && !readStoredMuted() && !ambienceGain) {
          beginAmbienceIfReady(delaySec)
        }
      })
      return
    }

    const startAt = ctx.currentTime + Math.max(0, delaySec)
    const bus = ctx.createGain()
    bus.gain.setValueAtTime(0.0001, startAt)
    bus.gain.linearRampToValueAtTime(1.0, startAt + 1.4)
    bus.connect(masterOut)
    ambienceGain = bus

    // Piano bus (0.32 gain, within 0.25–0.4) & Violin bus (0.14, seated under piano)
    const pianoBus = ctx.createGain()
    pianoBus.gain.setValueAtTime(0.32, startAt)
    pianoBus.connect(bus)

    const violinBus = ctx.createGain()
    violinBus.gain.setValueAtTime(0.14, startAt)
    violinBus.connect(bus)

    // Soft paper room-tone bed
    if (noiseBuffer) {
      const src = ctx.createBufferSource()
      src.buffer = noiseBuffer
      src.loop = true

      const paperFilter = ctx.createBiquadFilter()
      paperFilter.type = 'bandpass'
      paperFilter.frequency.setValueAtTime(600, startAt)
      paperFilter.Q.setValueAtTime(0.65, startAt)

      const paperGain = ctx.createGain()
      paperGain.gain.setValueAtTime(0.022, startAt)

      src.connect(paperFilter)
      paperFilter.connect(paperGain)
      paperGain.connect(bus)
      src.start(startAt)
      ambienceNoiseSource = src
    }

    const STEP_SEC = 2.0
    ambienceStep = 0
    nextBeatTime = startAt + 0.08
    scheduleMusicStep(ctx, pianoBus, violinBus, ambienceStep++, nextBeatTime)
    nextBeatTime += STEP_SEC

    ambienceTimer = window.setInterval(() => {
      if (!audioCtx || !ambienceGain || readStoredMuted()) return
      try {
        while (nextBeatTime < audioCtx.currentTime + 0.6) {
          scheduleMusicStep(
            audioCtx,
            pianoBus,
            violinBus,
            ambienceStep++,
            nextBeatTime,
          )
          nextBeatTime += STEP_SEC
        }
      } catch {
        // ignore
      }
    }, 350)
  } catch {
    // Never throw if audio is unavailable
  }
}

/** Ensures AudioContext exists and awaits resume inside a user gesture. */
export async function ensureAudioReady(): Promise<boolean> {
  hasUserInteracted = true
  if (readStoredMuted()) return false
  const ctx = getOrCreateContext()
  if (!ctx) return false
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume()
    }
    return ctx.state === 'running'
  } catch {
    return false
  }
}

/** Plays one soft felt-piano confirmation note when toggling sound ON. */
export async function playSoftPianoConfirm(): Promise<void> {
  const ok = await ensureAudioReady()
  if (!ok || !audioCtx || !masterOut) return
  try {
    scheduleFeltPianoNote(
      audioCtx,
      masterOut,
      293.66,
      audioCtx.currentTime + 0.02,
      1.35,
      0.24,
    )
  } catch {
    // ignore
  }
}

/** Starts subtle press-room felt piano & violin loop after user interaction. */
export function startPressAmbience(delaySec = 0): void {
  ambienceDesired = true
  beginAmbienceIfReady(delaySec)
}

/** Fades out and stops press-room ambience cleanly. */
export function stopPressAmbience(): void {
  ambienceDesired = false
  teardownAmbienceNodes(0.45)
}

/** Schedules the full 2-second cinematic folded-paper opening sequence on future AudioContext time. */
export async function playOpeningSequence(withMotion: boolean): Promise<void> {
  const ok = await ensureAudioReady()
  if (!ok || !audioCtx || !masterOut) return

  if (!withMotion) {
    startPressAmbience(0.05)
    return
  }

  const ctx = audioCtx
  const out = masterOut
  const t0 = ctx.currentTime + 0.02

  try {
    if (noiseBuffer) {
      // 1. Desk paper slide (0.00s)
      const slide = ctx.createBufferSource()
      slide.buffer = noiseBuffer
      slide.loop = true
      const slp = ctx.createBiquadFilter()
      slp.type = 'bandpass'
      slp.frequency.setValueAtTime(520, t0)
      slp.frequency.exponentialRampToValueAtTime(340, t0 + 0.22)
      slp.Q.setValueAtTime(0.9, t0)
      const sg = ctx.createGain()
      sg.gain.setValueAtTime(0.0001, t0)
      sg.gain.linearRampToValueAtTime(0.19, t0 + 0.05)
      sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24)
      slide.connect(slp)
      slp.connect(sg)
      sg.connect(out)
      slide.start(t0)
      slide.stop(t0 + 0.26)

      // 2. Fold rustle (0.18s)
      const tRustle = t0 + 0.18
      const rustle = ctx.createBufferSource()
      rustle.buffer = noiseBuffer
      rustle.loop = true
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.setValueAtTime(860, tRustle)
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.setValueAtTime(2050, tRustle)
      bp.frequency.exponentialRampToValueAtTime(1120, tRustle + 0.34)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, tRustle)
      g.gain.linearRampToValueAtTime(0.24, tRustle + 0.04)
      g.gain.linearRampToValueAtTime(0.11, tRustle + 0.15)
      g.gain.linearRampToValueAtTime(0.2, tRustle + 0.24)
      g.gain.exponentialRampToValueAtTime(0.0001, tRustle + 0.36)
      rustle.connect(hp)
      hp.connect(bp)
      bp.connect(g)
      g.connect(out)
      rustle.start(tRustle)
      rustle.stop(tRustle + 0.38)

      // 3. Sheet whoosh (0.36s)
      const tWhoosh = t0 + 0.36
      const whoosh = ctx.createBufferSource()
      whoosh.buffer = noiseBuffer
      whoosh.loop = true
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(280, tWhoosh)
      lp.frequency.exponentialRampToValueAtTime(1180, tWhoosh + 0.22)
      lp.frequency.exponentialRampToValueAtTime(240, tWhoosh + 0.56)
      const wg = ctx.createGain()
      wg.gain.setValueAtTime(0.0001, tWhoosh)
      wg.gain.linearRampToValueAtTime(0.28, tWhoosh + 0.16)
      wg.gain.exponentialRampToValueAtTime(0.0001, tWhoosh + 0.58)
      whoosh.connect(lp)
      lp.connect(wg)
      wg.connect(out)
      whoosh.start(tWhoosh)
      whoosh.stop(tWhoosh + 0.6)

      // 5. Ink pen scratch during underline (1.20s)
      const tPen = t0 + 1.2
      const penSrc = ctx.createBufferSource()
      penSrc.buffer = noiseBuffer
      penSrc.loop = true
      const pbp = ctx.createBiquadFilter()
      pbp.type = 'bandpass'
      pbp.frequency.setValueAtTime(2550, tPen)
      pbp.Q.setValueAtTime(2.6, tPen)
      const pg = ctx.createGain()
      pg.gain.setValueAtTime(0.0001, tPen)
      pg.gain.linearRampToValueAtTime(0.12, tPen + 0.04)
      pg.gain.linearRampToValueAtTime(0.09, tPen + 0.48)
      pg.gain.exponentialRampToValueAtTime(0.0001, tPen + 0.6)
      penSrc.connect(pbp)
      pbp.connect(pg)
      pg.connect(out)
      penSrc.start(tPen)
      penSrc.stop(tPen + 0.64)

      // 6a. Stamp paper slap transient (1.82s)
      const tStamp = t0 + 1.82
      const slap = ctx.createBufferSource()
      slap.buffer = noiseBuffer
      slap.loop = true
      const sbp = ctx.createBiquadFilter()
      sbp.type = 'lowpass'
      sbp.frequency.setValueAtTime(700, tStamp)
      const slg = ctx.createGain()
      slg.gain.setValueAtTime(0.0001, tStamp)
      slg.gain.linearRampToValueAtTime(0.26, tStamp + 0.008)
      slg.gain.exponentialRampToValueAtTime(0.0001, tStamp + 0.09)
      slap.connect(sbp)
      sbp.connect(slg)
      slg.connect(out)
      slap.start(tStamp)
      slap.stop(tStamp + 0.11)
    }

    // 4. Settle thump (0.94s)
    const tSettle = t0 + 0.94
    const osc = ctx.createOscillator()
    const tlp = ctx.createBiquadFilter()
    const tg = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(92, tSettle)
    osc.frequency.exponentialRampToValueAtTime(40, tSettle + 0.22)
    tlp.type = 'lowpass'
    tlp.frequency.setValueAtTime(175, tSettle)
    tg.gain.setValueAtTime(0.0001, tSettle)
    tg.gain.linearRampToValueAtTime(0.38, tSettle + 0.014)
    tg.gain.exponentialRampToValueAtTime(0.0001, tSettle + 0.28)
    osc.connect(tlp)
    tlp.connect(tg)
    tg.connect(out)
    osc.start(tSettle)
    osc.stop(tSettle + 0.3)

    // 6b. Heavy press stamp thump (1.82s)
    const tStamp = t0 + 1.82
    const stOsc = ctx.createOscillator()
    const stLp = ctx.createBiquadFilter()
    const stG = ctx.createGain()
    stOsc.type = 'sine'
    stOsc.frequency.setValueAtTime(76, tStamp)
    stOsc.frequency.exponentialRampToValueAtTime(34, tStamp + 0.26)
    stLp.type = 'lowpass'
    stLp.frequency.setValueAtTime(150, tStamp)
    stG.gain.setValueAtTime(0.0001, tStamp)
    stG.gain.linearRampToValueAtTime(0.46, tStamp + 0.01)
    stG.gain.exponentialRampToValueAtTime(0.0001, tStamp + 0.32)
    stOsc.connect(stLp)
    stLp.connect(stG)
    stG.connect(out)
    stOsc.start(tStamp)
    stOsc.stop(tStamp + 0.34)

    // 7. Felt piano & warm violin fade in after stamp (2.04s)
    startPressAmbience(2.04)
  } catch {
    // ignore
  }
}

/** Dry paper fold rustle on opening the folded newspaper. */
export function playPaperFoldRustle(): void {
  const ready = readyNodes()
  if (!ready || !noiseBuffer) return
  try {
    const { ctx, out } = ready
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    src.loop = true

    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(900, now)

    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(2100, now)
    bp.frequency.exponentialRampToValueAtTime(1150, now + 0.32)
    bp.Q.setValueAtTime(1.1, now)

    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.18, now + 0.04)
    g.gain.linearRampToValueAtTime(0.09, now + 0.14)
    g.gain.linearRampToValueAtTime(0.15, now + 0.22)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36)

    src.connect(hp)
    hp.connect(bp)
    bp.connect(g)
    g.connect(out)
    src.start(now)
    src.stop(now + 0.38)
  } catch {
    // ignore
  }
}

/** Soft wide sheet whoosh as the folded broadsheet expands. */
export function playSheetUnfoldWhoosh(): void {
  const ready = readyNodes()
  if (!ready || !noiseBuffer) return
  try {
    const { ctx, out } = ready
    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    src.loop = true

    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(320, now)
    lp.frequency.exponentialRampToValueAtTime(1100, now + 0.22)
    lp.frequency.exponentialRampToValueAtTime(260, now + 0.56)

    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.22, now + 0.16)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58)

    src.connect(lp)
    lp.connect(g)
    g.connect(out)
    src.start(now)
    src.stop(now + 0.6)
  } catch {
    // ignore
  }
}

/** Low physical press thump when the broadsheet settles on the desk. */
export function playPressSettleThump(): void {
  const ready = readyNodes()
  if (!ready) return
  try {
    const { ctx, out } = ready
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const lp = ctx.createBiquadFilter()
    const g = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(92, now)
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.22)

    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(170, now)

    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(0.34, now + 0.014)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)

    osc.connect(lp)
    lp.connect(g)
    g.connect(out)
    osc.start(now)
    osc.stop(now + 0.3)
  } catch {
    // ignore
  }
}

export function setSoundMuted(muted: boolean): boolean {
  mutedCache = muted
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0')
  } catch {
    // Ignore storage errors
  }
  if (muted) {
    teardownAmbienceNodes(0.35)
  } else if (ambienceDesired && hasUserInteracted) {
    beginAmbienceIfReady()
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
      try {
        audioCtx = new Ctor({ latencyHint: 'playback' })
      } catch {
        audioCtx = new Ctor()
      }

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
let cachedContinuousNibBuf: AudioBuffer | null = null
let cachedContinuousNibRate = 0

function getContinuousNibBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedContinuousNibBuf && cachedContinuousNibRate === ctx.sampleRate) {
    return cachedContinuousNibBuf
  }
  const len = Math.max(1, Math.floor(ctx.sampleRate * 1.6))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const ch = buf.getChannelData(0)
  // Smooth continuous paper-grain noise with zero periodic stops/starts
  let last = 0
  for (let n = 0; n < len; n++) {
    const white = Math.random() * 2 - 1
    last = last * 0.42 + white * 0.58
    ch[n] = last * 0.24
  }
  cachedContinuousNibBuf = buf
  cachedContinuousNibRate = ctx.sampleRate
  return buf
}

export interface PenStrokeAudioHandle {
  setSpeed: (normalizedSpeed: number) => void
  stop: () => void
}

/**
 * Continuous smooth nib-on-paper scratch for circling and line drawing.
 * Volume and brightness track instantaneous pen speed; no writing stops/starts.
 */
export function startContinuousPenScratch(): PenStrokeAudioHandle | null {
  try {
    const nodes = readyNodes()
    if (!nodes) return null
    const { ctx, out } = nodes
    const src = ctx.createBufferSource()
    src.buffer = getContinuousNibBuffer(ctx)
    src.loop = true

    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(2100, ctx.currentTime)

    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(4800, ctx.currentTime)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)

    src.connect(hp)
    hp.connect(lp)
    lp.connect(gain)
    gain.connect(out)
    src.start()

    let stopped = false

    return {
      setSpeed(normalizedSpeed: number) {
        if (stopped) return
        const now = ctx.currentTime
        if (isSoundMuted()) {
          gain.gain.setTargetAtTime(0.0001, now, 0.025)
          return
        }
        const s = Math.max(0, Math.min(1, normalizedSpeed))
        const targetGain = 0.015 + s * 0.165
        const targetCutoff = 3600 + s * 2800
        gain.gain.setTargetAtTime(targetGain, now, 0.035)
        lp.frequency.setTargetAtTime(targetCutoff, now, 0.04)
      },
      stop() {
        if (stopped) return
        stopped = true
        const now = ctx.currentTime
        try {
          gain.gain.cancelScheduledValues(now)
          gain.gain.setTargetAtTime(0.0001, now, 0.02)
          src.stop(now + 0.09)
        } catch {
          // Ignore already stopped source
        }
      },
    }
  } catch {
    return null
  }
}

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
