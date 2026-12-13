/**
 * Exact Web Audio score & physical foley ported from intro__1.html reference:
 * compressor, room ambience, 3.5s concert-hall convolver reverb, harmonic piano,
 * vibrato strings, delivery timeline cues, and unfold finale arpeggio.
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

export function createIntroAudio(initialMuted: boolean): IntroAudioEngine | null {
  if (typeof window === 'undefined') return null
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!AC) return null

  let ac: AudioContext
  try {
    ac = new AC()
  } catch {
    return null
  }

  const out = ac.createDynamicsCompressor()
  const master = ac.createGain()
  master.gain.value = initialMuted ? 0 : 1
  master.connect(out)
  out.connect(ac.destination)

  // Generated 3.5s concert hall impulse response
  const hall = ac.createConvolver()
  const wet = ac.createGain()
  {
    const n = (ac.sampleRate * 3.5) | 0
    const b = ac.createBuffer(2, n, ac.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c)
      for (let i = 0; i < n; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3)
      }
    }
    hall.buffer = b
  }
  wet.gain.value = 0.4
  hall.connect(wet)
  wet.connect(master)

  let ambienceSrc: AudioBufferSourceNode | null = null
  let scoreStarted = false
  let disposed = false

  const tone = (
    f: number,
    end: number,
    dur: number,
    v: number,
    type: OscillatorType = 'sine',
  ) => {
    if (disposed || ac.state !== 'running') return
    const o = ac.createOscillator()
    const g = ac.createGain()
    const n = ac.currentTime
    o.type = type
    o.frequency.setValueAtTime(f, n)
    o.frequency.exponentialRampToValueAtTime(Math.max(1, end), n + dur)
    g.gain.setValueAtTime(v, n)
    g.gain.exponentialRampToValueAtTime(0.001, n + dur)
    o.connect(g)
    g.connect(master)
    o.start(n)
    o.stop(n + dur)
  }

  const noise = (
    dur: number,
    freq: number,
    vol: number,
    type: BiquadFilterType = 'lowpass',
  ) => {
    if (disposed || ac.state !== 'running') return
    const buf = ac.createBuffer(1, Math.max(1, (ac.sampleRate * dur) | 0), ac.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2)
    }
    const s = ac.createBufferSource()
    const f = ac.createBiquadFilter()
    const g = ac.createGain()
    s.buffer = buf
    f.type = type
    f.frequency.value = freq
    g.gain.value = vol
    s.connect(f)
    f.connect(g)
    g.connect(master)
    s.start()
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
  ) => {
    if (disposed) return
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
    if (type === 'sawtooth') {
      const l = ac.createOscillator()
      const depth = ac.createGain()
      l.frequency.value = 5.2
      depth.gain.value = 7
      l.connect(depth)
      depth.connect(o.detune)
      l.start(when)
      l.stop(end)
    }
    o.start(when)
    o.stop(end)
  }

  const piano = (m: number, when: number, v: number) => {
    ;(
      [
        [1, 1, 3.2],
        [2, 0.35, 1.8],
        [3, 0.15, 1.1],
        [4, 0.06, 0.7],
      ] as const
    ).forEach(([h, a, len]) =>
      voice('sine', hz(m) * h * (1 + h * h * 0.0004), when, v * a, 0.006, 0, len, 6000),
    )
  }

  const strings = (notes: number[], when: number, dur: number, v: number) => {
    notes.forEach((m) =>
      [-9, 8].forEach((d) =>
        voice(
          'sawtooth',
          hz(m),
          when,
          v,
          dur * 0.45,
          dur * 0.25,
          dur * 0.3 + 0.6,
          1100,
          d,
        ),
      ),
    )
  }

  const startAmbience = () => {
    if (ambienceSrc || disposed || ac.state !== 'running') return
    const b = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate)
    const d = b.getChannelData(0)
    let l = 0
    for (let i = 0; i < d.length; i++) {
      l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02
      d[i] = l * 3.5
    }
    const n = ac.createBufferSource()
    const g = ac.createGain()
    n.buffer = b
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
    const n = ac.currentTime + 0.05
    // Low D drone: waiting
    strings([38, 45], n, 6.6, 0.028)
    ;(
      [
        [74, 0.5],
        [69, 1.6],
        [77, 2.7],
        [76, 3.4],
      ] as const
    ).forEach(([m, t]) => piano(m, n + t, 0.11))
    // Rising strings with each shove
    strings([50, 57, 62, 65], n + 3.5, 1.5, 0.016)
    strings([46, 58, 65, 69], n + 4.6, 1.5, 0.02)
    strings([45, 57, 64, 73], n + 5.5, 1.6, 0.027)
    // Landing chord
    ;[38, 50, 62, 65, 69, 74].forEach((m, i) =>
      piano(m, n + 7.35 + i * 0.025, 0.13),
    )
    strings([38, 50, 57, 65], n + 7.4, 6, 0.022)
    // Melody after landing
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
      const n = ac.currentTime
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
