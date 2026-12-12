import { useEffect, useRef, useState } from 'react'
import { useVoiceInput } from '../hooks/useVoiceInput'
import type { WrappedFormInput } from '../types/wrapped'
import {
  clearStoredPhoto,
  getStoredPhoto,
  halftoneFromFile,
  storePhoto,
} from '../utils/halftone'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

const WAVEFORM_BAR_COUNT = 12

interface FormState {
  displayName: string
  role: string
  dreamRole: string
  applications: string
  interviews: string
  rejections: string
  offers: string
  hardestMonth: string
  peakMonth: string
  topSkill: string
  storyText: string
}

interface FormErrors {
  displayName?: string
  applications?: string
  interviews?: string
  rejections?: string
  offers?: string
}

const INITIAL_FORM: FormState = {
  displayName: '',
  role: '',
  dreamRole: '',
  applications: '',
  interviews: '',
  rejections: '',
  offers: '',
  hardestMonth: '',
  peakMonth: '',
  topSkill: '',
  storyText: '',
}

interface CreateFormProps {
  onBack: () => void
  onSubmit?: (data: WrappedFormInput) => void
  initialValues?: Partial<WrappedFormInput>
  submitError?: string | null
  onRetry?: () => void
}

function parseRequiredCount(
  raw: string,
  label: string,
): { value: number | null; error?: string } {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return {
      value: null,
      error: `Enter your ${label.toLowerCase()} count (0 or more).`,
    }
  }
  const num = Number(trimmed)
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    return {
      value: null,
      error: `${label} must be a whole number of 0 or more.`,
    }
  }
  if (num > 100000) {
    return { value: null, error: `${label} must be 100,000 or less.` }
  }
  return { value: num }
}

function isValidCount(raw: string): boolean {
  const trimmed = raw.trim()
  if (trimmed === '') return false
  const num = Number(trimmed)
  return Number.isFinite(num) && Number.isInteger(num) && num >= 0 && num <= 100000
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function CreateForm({
  onBack,
  onSubmit,
  initialValues,
  submitError,
  onRetry,
}: CreateFormProps) {
  const [form, setForm] = useState<FormState>(() => ({
    ...INITIAL_FORM,
    displayName: initialValues?.displayName ?? '',
    role: initialValues?.role ?? '',
    dreamRole: initialValues?.dreamRole ?? '',
    applications:
      initialValues?.applications !== undefined
        ? String(initialValues.applications)
        : '',
    interviews:
      initialValues?.interviews !== undefined
        ? String(initialValues.interviews)
        : '',
    rejections:
      initialValues?.rejections !== undefined
        ? String(initialValues.rejections)
        : '',
    offers:
      initialValues?.offers !== undefined ? String(initialValues.offers) : '',
    hardestMonth: initialValues?.hardestMonth ?? '',
    peakMonth: initialValues?.peakMonth ?? '',
    topSkill: initialValues?.topSkill ?? '',
    storyText: initialValues?.storyText ?? '',
  }))

  const [errors, setErrors] = useState<FormErrors>({})
  const [monthlyRows, setMonthlyRows] = useState<string[][]>(() =>
    MONTHS.map((_, n) => {
      const pair = initialValues?.monthly?.[n]
      return pair ? [String(pair[0]), String(pair[1])] : ['', '']
    }),
  )
  const [photo, setPhoto] = useState<string>(() => getStoredPhoto())
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [isPlaceholderGenerating, setIsPlaceholderGenerating] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [audioLevels, setAudioLevels] = useState<number[] | null>(null)

  const {
    transcript,
    interimTranscript,
    isListening,
    isSupported,
    error: voiceError,
    language,
    setLanguage,
    start,
    stop,
  } = useVoiceInput('en-US')

  const appliedTranscriptLenRef = useRef(0)

  useEffect(() => {
    if (!isListening) {
      setElapsedSec(0)
      return
    }
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isListening])

  // Web Audio analyser for live mic waveform; falls back cleanly to CSS pulse if unavailable
  useEffect(() => {
    if (!isListening) {
      setAudioLevels(null)
      return
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof AudioContext === 'undefined'
    ) {
      setAudioLevels(null)
      return
    }

    let cancelled = false
    let rafId = 0
    let stream: MediaStream | null = null
    let audioCtx: AudioContext | null = null

    async function startAnalyser() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        audioCtx = new AudioContext()
        const source = audioCtx.createMediaStreamSource(stream)
        const analyser = audioCtx.createAnalyser()
        analyser.fftSize = 64
        source.connect(analyser)

        const data = new Uint8Array(analyser.frequencyBinCount)

        const sample = () => {
          if (cancelled) return
          analyser.getByteFrequencyData(data)
          const bars: number[] = []
          for (let i = 0; i < WAVEFORM_BAR_COUNT; i++) {
            const bin = data[i % data.length] ?? 0
            bars.push(Math.max(0.18, Math.min(1, bin / 180)))
          }
          setAudioLevels(bars)
          rafId = requestAnimationFrame(sample)
        }
        rafId = requestAnimationFrame(sample)
      } catch {
        // Fallback to CSS pulse bars when mic stream permission is unavailable
        if (!cancelled) {
          setAudioLevels(null)
        }
      }
    }

    void startAnalyser()

    return () => {
      cancelled = true
      if (rafId) cancelAnimationFrame(rafId)
      if (stream) {
        stream.getTracks().forEach((t) => t.stop())
      }
      if (audioCtx) {
        void audioCtx.close()
      }
      setAudioLevels(null)
    }
  }, [isListening])

  useEffect(() => {
    if (transcript.length > appliedTranscriptLenRef.current) {
      const delta = transcript.slice(appliedTranscriptLenRef.current)
      appliedTranscriptLenRef.current = transcript.length
      if (delta.trim().length > 0) {
        setForm((prev) => {
          const needsSpace =
            prev.storyText.length > 0 &&
            !/\s$/.test(prev.storyText) &&
            !/^\s/.test(delta)
          return {
            ...prev,
            storyText: `${prev.storyText}${needsSpace ? ' ' : ''}${delta}`,
          }
        })
      }
    }
  }, [transcript])

  const updateField = <K extends keyof FormState>(
    field: K,
    value: FormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (field in errors) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const handleToggleVoice = () => {
    if (isListening) {
      stop()
    } else {
      start()
    }
  }

  const isReadyToWrap =
    form.displayName.trim().length > 0 &&
    isValidCount(form.applications) &&
    isValidCount(form.interviews) &&
    isValidCount(form.rejections) &&
    isValidCount(form.offers)

  const previewFirstName = form.displayName.trim().split(/\s+/)[0] || 'YOUR NAME'
  const previewRole = form.role.trim() || 'JOB SEEKER'

  const updateMonthly = (month: number, col: 0 | 1, value: string) => {
    setMonthlyRows((prev) =>
      prev.map((row, n) =>
        n === month ? (col === 0 ? [value, row[1]] : [row[0], value]) : row,
      ),
    )
  }

  const handlePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setPhotoBusy(true)
    setPhotoError(null)
    try {
      const dataUrl = await halftoneFromFile(file)
      storePhoto(dataUrl)
      setPhoto(dataUrl)
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Could not process that photo.',
      )
    } finally {
      setPhotoBusy(false)
    }
  }

  const handleRemovePhoto = () => {
    clearStoredPhoto()
    setPhoto('')
    setPhotoError(null)
  }

  const buildMonthly = (): Array<[number, number]> | null => {
    const anyEntered = monthlyRows.some(
      (row) => row[0].trim() !== '' || row[1].trim() !== '',
    )
    if (!anyEntered) return null
    return monthlyRows.map((row) => {
      const toCount = (raw: string) => {
        const n = Math.trunc(Number(raw))
        return Number.isFinite(n) ? Math.min(100000, Math.max(0, n)) : 0
      }
      return [toCount(row[0]), toCount(row[1])] as [number, number]
    })
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const nextErrors: FormErrors = {}
    if (!form.displayName.trim()) {
      nextErrors.displayName = 'Please enter your name.'
    }

    const apps = parseRequiredCount(form.applications, 'Applications')
    if (apps.error) nextErrors.applications = apps.error

    const ints = parseRequiredCount(form.interviews, 'Interviews')
    if (ints.error) nextErrors.interviews = ints.error

    const rejs = parseRequiredCount(form.rejections, 'Rejections')
    if (rejs.error) nextErrors.rejections = rejs.error

    const offs = parseRequiredCount(form.offers, 'Offers')
    if (offs.error) nextErrors.offers = offs.error

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    if (isListening) {
      stop()
    }

    const payload: WrappedFormInput = {
      displayName: form.displayName.trim(),
      role: form.role.trim(),
      dreamRole: form.dreamRole.trim(),
      applications: apps.value ?? 0,
      interviews: ints.value ?? 0,
      rejections: rejs.value ?? 0,
      offers: offs.value ?? 0,
      hardestMonth: form.hardestMonth,
      peakMonth: form.peakMonth,
      topSkill: form.topSkill.trim(),
      storyText: form.storyText.trim(),
      monthly: buildMonthly(),
    }

    if (onSubmit) {
      onSubmit(payload)
    } else {
      setIsPlaceholderGenerating(true)
    }
  }

  if (isPlaceholderGenerating) {
    return (
      <section className="create-shell">
        <div className="landing-card">
          <span className="mono-label cinema-kicker">WRAPPING YOUR YEAR</span>
          <h1 className="landing-title">Preparing your 2026 deck…</h1>
          <p className="landing-pitch">
            Your details are validated and ready.
          </p>
          <div className="landing-actions">
            <button
              type="button"
              className="btn-pill btn-pill-outline"
              onClick={() => setIsPlaceholderGenerating(false)}
            >
              Back to form
            </button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="create-shell create-newsprint">
      <div className="create-masthead">
        <div className="create-masthead-top">
          <button
            type="button"
            className="btn-link mono-label"
            onClick={onBack}
          >
            ← FRONT PAGE
          </button>
          <span className="mono-label create-masthead-vol">
            CLASSIFIED SUBMISSION FORM
          </span>
        </div>
        <div className="create-heading">
          <span className="mono-label cinema-kicker">
            ROZGAR WRAPPED &bull; VOL. 1, NO. 2026
          </span>
          <h1 className="create-title">Tell us about your year.</h1>
          <p className="create-subtitle serif-italic">
            Share your numbers and your story in Urdu or English. Sixty seconds
            to a 7-poster edition.
          </p>
          <p className="mono-label required-legend">
            <span className="required-mark">*</span> REQUIRED FIELDS
          </p>
        </div>
      </div>

      {submitError && (
        <div className="form-banner-error" role="alert">
          <span className="mono-label form-banner-kicker">
            PRESS DELAYED
          </span>
          <p>{submitError}</p>
          {onRetry && (
            <button
              type="button"
              className="btn-print btn-print-outline btn-compact"
              onClick={onRetry}
            >
              Try again
            </button>
          )}
        </div>
      )}

      <form className="create-form" onSubmit={handleSubmit} noValidate>
        {/* 01 / About you */}
        <fieldset className="form-section">
          <div className="section-head">
            <span className="mono-label section-kicker">01 / ABOUT YOU</span>
            <legend className="section-title">Who ran this year?</legend>
          </div>

          <div className="field">
            <label className="field-label mono-label" htmlFor="displayName">
              DISPLAY NAME <span className="required-mark">*</span>
            </label>
            <input
              id="displayName"
              name="displayName"
              type="text"
              autoComplete="given-name"
              placeholder="e.g. Ayesha"
              maxLength={60}
              value={form.displayName}
              onChange={(e) => updateField('displayName', e.target.value)}
              aria-invalid={Boolean(errors.displayName)}
              aria-describedby={
                errors.displayName ? 'displayName-error' : undefined
              }
            />
            {errors.displayName && (
              <p id="displayName-error" className="field-error" role="alert">
                {errors.displayName}
              </p>
            )}
          </div>

          <div className="field-grid-2">
            <div className="field">
              <label className="field-label mono-label" htmlFor="role">
                CURRENT ROLE
              </label>
              <input
                id="role"
                name="role"
                type="text"
                placeholder="e.g. Junior Developer"
                maxLength={80}
                value={form.role}
                onChange={(e) => updateField('role', e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label mono-label" htmlFor="dreamRole">
                DREAM ROLE
              </label>
              <input
                id="dreamRole"
                name="dreamRole"
                type="text"
                placeholder="e.g. Product Engineer"
                maxLength={80}
                value={form.dreamRole}
                onChange={(e) => updateField('dreamRole', e.target.value)}
              />
            </div>
          </div>

          {/* Live classified ad proof */}
          <div className="gallery-preview-wrap">
            <div className="gallery-preview-chip ad-proof-chip">
              <span className="mono-label ad-proof-tag">AD PROOF</span>
              <span className="mono-label gallery-preview-name">
                {previewFirstName}
              </span>
              <span className="mono-label gallery-preview-role">
                {previewRole}
              </span>
            </div>
            <span className="gallery-preview-caption serif-italic">
              This is how you will appear in the classifieds gallery.
            </span>
          </div>
        </fieldset>

        {/* 02 / Your year in numbers */}
        <fieldset className="form-section">
          <div className="section-head">
            <span className="mono-label section-kicker">
              02 / YOUR YEAR IN NUMBERS
            </span>
            <legend className="section-title">Count the reps.</legend>
          </div>

          <div className="field-grid-2">
            <div className="field">
              <label className="field-label mono-label" htmlFor="applications">
                APPLICATIONS SENT <span className="required-mark">*</span>
              </label>
              <input
                id="applications"
                name="applications"
                type="number"
                className="input-display-number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                placeholder="0"
                value={form.applications}
                onChange={(e) => updateField('applications', e.target.value)}
                aria-invalid={Boolean(errors.applications)}
                aria-describedby={
                  errors.applications ? 'applications-error' : undefined
                }
              />
              {errors.applications && (
                <p id="applications-error" className="field-error" role="alert">
                  {errors.applications}
                </p>
              )}
            </div>

            <div className="field">
              <label className="field-label mono-label" htmlFor="interviews">
                INTERVIEWS <span className="required-mark">*</span>
              </label>
              <input
                id="interviews"
                name="interviews"
                type="number"
                className="input-display-number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                placeholder="0"
                value={form.interviews}
                onChange={(e) => updateField('interviews', e.target.value)}
                aria-invalid={Boolean(errors.interviews)}
                aria-describedby={
                  errors.interviews ? 'interviews-error' : undefined
                }
              />
              {errors.interviews && (
                <p id="interviews-error" className="field-error" role="alert">
                  {errors.interviews}
                </p>
              )}
            </div>

            <div className="field">
              <label className="field-label mono-label" htmlFor="rejections">
                REJECTIONS <span className="required-mark">*</span>
              </label>
              <input
                id="rejections"
                name="rejections"
                type="number"
                className="input-display-number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                placeholder="0"
                value={form.rejections}
                onChange={(e) => updateField('rejections', e.target.value)}
                aria-invalid={Boolean(errors.rejections)}
                aria-describedby={
                  errors.rejections ? 'rejections-error' : undefined
                }
              />
              {errors.rejections && (
                <p id="rejections-error" className="field-error" role="alert">
                  {errors.rejections}
                </p>
              )}
            </div>

            <div className="field">
              <label className="field-label mono-label" htmlFor="offers">
                OFFERS <span className="required-mark">*</span>
              </label>
              <input
                id="offers"
                name="offers"
                type="number"
                className="input-display-number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                placeholder="0"
                value={form.offers}
                onChange={(e) => updateField('offers', e.target.value)}
                aria-invalid={Boolean(errors.offers)}
                aria-describedby={errors.offers ? 'offers-error' : undefined}
              />
              {errors.offers && (
                <p id="offers-error" className="field-error" role="alert">
                  {errors.offers}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        {/* 03 / Your year in moments */}
        <fieldset className="form-section">
          <div className="section-head">
            <span className="mono-label section-kicker">
              03 / YOUR YEAR IN MOMENTS
            </span>
            <legend className="section-title">The highs and lows.</legend>
          </div>

          <div className="field-grid-2">
            <div className="field">
              <label className="field-label mono-label" htmlFor="hardestMonth">
                HARDEST MONTH
              </label>
              <select
                id="hardestMonth"
                name="hardestMonth"
                className="custom-select"
                value={form.hardestMonth}
                onChange={(e) => updateField('hardestMonth', e.target.value)}
              >
                <option value="">Select a month</option>
                {MONTHS.map((month) => (
                  <option key={month} value={month}>
                    {month}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label mono-label" htmlFor="peakMonth">
                PEAK MONTH
              </label>
              <select
                id="peakMonth"
                name="peakMonth"
                className="custom-select"
                value={form.peakMonth}
                onChange={(e) => updateField('peakMonth', e.target.value)}
              >
                <option value="">Select a month</option>
                {MONTHS.map((month) => (
                  <option key={month} value={month}>
                    {month}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field-label mono-label" htmlFor="topSkill">
              TOP SKILL YOU LEANED ON
            </label>
            <input
              id="topSkill"
              name="topSkill"
              type="text"
              placeholder="e.g. TypeScript, System Design, Sales"
              maxLength={80}
              value={form.topSkill}
              onChange={(e) => updateField('topSkill', e.target.value)}
            />
          </div>
        </fieldset>

        {/* 04 / Your story */}
        <fieldset className="form-section">
          <div className="section-head">
            <span className="mono-label section-kicker">04 / YOUR STORY</span>
            <legend className="section-title">Speak or write it out.</legend>
          </div>
          <p className="section-hint">
            Tell us how 2026 felt in Urdu or English. Your voice appends
            directly into the box below.
          </p>

          <div className="voice-studio">
            <div className="lang-toggle" role="group" aria-label="Voice language">
              <button
                type="button"
                className={`lang-pill mono-label ${
                  language === 'en-US' ? 'lang-pill-active' : ''
                }`}
                onClick={() => setLanguage('en-US')}
                aria-pressed={language === 'en-US'}
              >
                ENGLISH
              </button>
              <button
                type="button"
                className={`lang-pill mono-label ${
                  language === 'ur-PK' ? 'lang-pill-active' : ''
                }`}
                onClick={() => setLanguage('ur-PK')}
                aria-pressed={language === 'ur-PK'}
              >
                URDU / اردو
              </button>
            </div>

            <button
              type="button"
              className={`voice-orb-wrap voice-row-btn ${
                isListening ? 'voice-row-listening' : ''
              }`}
              onClick={handleToggleVoice}
              disabled={!isSupported}
              aria-pressed={isListening}
              aria-label={
                isListening ? 'Stop voice recording' : 'Start voice recording'
              }
            >
              <span
                className={`voice-orb ${isListening ? 'voice-orb-listening' : ''}`}
                aria-hidden="true"
              >
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              </span>

              <span className="voice-orb-meta">
                {isListening ? (
                  <>
                    <span className="mono-label voice-status-live">
                      LISTENING &bull; {formatElapsed(elapsedSec)}
                    </span>
                    <span className="waveform-bars" aria-hidden="true">
                      {Array.from({ length: WAVEFORM_BAR_COUNT }).map((_, i) => (
                        <span
                          key={i}
                          className={`waveform-bar ${
                            audioLevels ? 'waveform-bar-live' : 'waveform-bar-css'
                          }`}
                          style={
                            audioLevels
                              ? {
                                  transform: `scaleY(${audioLevels[i] ?? 0.25})`,
                                }
                              : { animationDelay: `${i * 75}ms` }
                          }
                        />
                      ))}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="mono-label voice-status-idle">
                      TAP ANYWHERE TO SPEAK
                    </span>
                    <span className="voice-orb-hint">
                      {language === 'ur-PK'
                        ? 'Urdu (ur-PK)'
                        : 'English (en-US)'}
                    </span>
                  </>
                )}
              </span>
            </button>
          </div>

          {!isSupported && (
            <p className="voice-note" role="status">
              Voice input is not supported in this browser. You can still type
              your story below in Urdu or English.
            </p>
          )}

          {isSupported && voiceError && (
            <p className="voice-note" role="status">
              Microphone note: {voiceError}. You can keep typing below anytime.
            </p>
          )}

          <div className="field">
            <label className="field-label mono-label" htmlFor="storyText">
              YOUR 2026 STORY (OPTIONAL)
            </label>
            <textarea
              id="storyText"
              name="storyText"
              rows={5}
              maxLength={2000}
              placeholder="What kept you going? Any plot twists, late-night applications, or breakthroughs?"
              value={form.storyText}
              onChange={(e) => updateField('storyText', e.target.value)}
            />
            {isListening && interimTranscript && (
              <p className="interim-transcript" aria-live="polite">
                Hearing: {interimTranscript}
              </p>
            )}
          </div>

          <p className="story-privacy-note">
            Your voice is transcribed in your browser. Only the text you keep is
            saved with your Wrapped.
          </p>
        </fieldset>

        {/* 05 / Optional extras: monthly numbers and front-page photo */}
        <fieldset className="form-section">
          <div className="section-head">
            <span className="mono-label section-kicker">
              05 / OPTIONAL EXTRAS
            </span>
            <legend className="section-title">Monthly numbers and photo.</legend>
          </div>

          <details className="monthly-details">
            <summary className="monthly-summary mono-label">
              MONTHLY NUMBERS (OPTIONAL)
            </summary>
            <p className="section-hint">
              Fill in the months you remember. Blank months count as zero. Your
              newspaper uses only what you enter here.
            </p>
            <div className="monthly-grid" role="group" aria-label="Monthly numbers">
              <span className="mono-label monthly-head">MONTH</span>
              <span className="mono-label monthly-head">APPLICATIONS</span>
              <span className="mono-label monthly-head">INTERVIEWS</span>
              {MONTHS.map((month, n) => (
                <div className="monthly-row" key={month}>
                  <span className="monthly-month mono-label">
                    {month.slice(0, 3)}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100000}
                    step={1}
                    placeholder="0"
                    aria-label={`${month} applications`}
                    value={monthlyRows[n][0]}
                    onChange={(e) => updateMonthly(n, 0, e.target.value)}
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100000}
                    step={1}
                    placeholder="0"
                    aria-label={`${month} interviews`}
                    value={monthlyRows[n][1]}
                    onChange={(e) => updateMonthly(n, 1, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </details>

          <div className="field photo-field">
            <label className="field-label mono-label" htmlFor="frontPhoto">
              FRONT-PAGE PHOTO (OPTIONAL)
            </label>
            <input
              id="frontPhoto"
              type="file"
              accept="image/*"
              onChange={handlePhoto}
              disabled={photoBusy}
            />
            <p className="story-privacy-note">
              Your photo is turned into halftone dots in your browser and kept on
              this device only. It is never uploaded.
            </p>
            {photoError && (
              <p className="field-error" role="alert">
                {photoError}
              </p>
            )}
            {photo && (
              <div className="halftone-preview">
                <img src={photo} alt="Halftone preview of your front-page photo" />
                <button
                  type="button"
                  className="btn-print btn-print-outline btn-compact"
                  onClick={handleRemovePhoto}
                >
                  Remove photo
                </button>
              </div>
            )}
          </div>
        </fieldset>

        <div className="form-submit-sticky">
          {isReadyToWrap && (
            <p className="ready-summary-line mono-label" role="status">
              Ready. Sixty seconds from now, this is a story.
            </p>
          )}
          <button
            type="submit"
            className="btn-print btn-print-vermilion btn-submit-print"
          >
            Wrap my year
          </button>
        </div>
      </form>
    </section>
  )
}
