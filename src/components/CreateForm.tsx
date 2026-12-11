import { useEffect, useRef, useState } from 'react'
import { useVoiceInput } from '../hooks/useVoiceInput'
import type { WrappedFormInput } from '../types/wrapped'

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

function parseRequiredCount(raw: string, label: string): { value: number | null; error?: string } {
  const trimmed = raw.trim()
  if (trimmed === '') {
    return { value: null, error: `Enter your ${label.toLowerCase()} count (0 or more).` }
  }
  const num = Number(trimmed)
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    return { value: null, error: `${label} must be a whole number of 0 or more.` }
  }
  if (num > 100000) {
    return { value: null, error: `${label} must be 100,000 or less.` }
  }
  return { value: num }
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
      initialValues?.applications !== undefined ? String(initialValues.applications) : '',
    interviews:
      initialValues?.interviews !== undefined ? String(initialValues.interviews) : '',
    rejections:
      initialValues?.rejections !== undefined ? String(initialValues.rejections) : '',
    offers: initialValues?.offers !== undefined ? String(initialValues.offers) : '',
    hardestMonth: initialValues?.hardestMonth ?? '',
    peakMonth: initialValues?.peakMonth ?? '',
    topSkill: initialValues?.topSkill ?? '',
    storyText: initialValues?.storyText ?? '',
  }))

  const [errors, setErrors] = useState<FormErrors>({})
  const [isPlaceholderGenerating, setIsPlaceholderGenerating] = useState(false)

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

  const updateField = <K extends keyof FormState>(field: K, value: FormState[K]) => {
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
          <span className="route-eyebrow">Wrapping your year</span>
          <h1 className="landing-title">Preparing your 2026 deck…</h1>
          <p className="landing-pitch">
            Your details are validated and ready. AI generation will be wired
            next.
          </p>
          <div className="landing-actions">
            <button
              type="button"
              className="btn btn-secondary"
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
    <section className="create-shell">
      <div className="create-header">
        <button type="button" className="btn-link" onClick={onBack}>
          ← Back
        </button>
        <div className="create-heading">
          <span className="route-eyebrow">Rozgar Wrapped 2026</span>
          <h1 className="create-title">Tell us about your year</h1>
          <p className="create-subtitle">
            Share your numbers and your story in Urdu or English. We will turn
            it into a shareable 7-card deck.
          </p>
        </div>
      </div>

      {submitError && (
        <div className="form-banner-error" role="alert">
          <p>{submitError}</p>
          {onRetry && (
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={onRetry}
            >
              Try again
            </button>
          )}
        </div>
      )}

      <form className="create-form" onSubmit={handleSubmit} noValidate>
        {/* a) About you */}
        <fieldset className="form-section">
          <legend className="section-title">About you</legend>

          <div className="field">
            <label className="field-label" htmlFor="displayName">
              Display name <span className="required-mark">*</span>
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
              aria-describedby={errors.displayName ? 'displayName-error' : undefined}
            />
            {errors.displayName && (
              <p id="displayName-error" className="field-error" role="alert">
                {errors.displayName}
              </p>
            )}
          </div>

          <div className="field-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="role">
                Current role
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
              <label className="field-label" htmlFor="dreamRole">
                Dream role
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
        </fieldset>

        {/* b) Your year in numbers */}
        <fieldset className="form-section">
          <legend className="section-title">Your year in numbers</legend>

          <div className="field-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="applications">
                Applications sent <span className="required-mark">*</span>
              </label>
              <input
                id="applications"
                name="applications"
                type="number"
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
              <label className="field-label" htmlFor="interviews">
                Interviews <span className="required-mark">*</span>
              </label>
              <input
                id="interviews"
                name="interviews"
                type="number"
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
              <label className="field-label" htmlFor="rejections">
                Rejections <span className="required-mark">*</span>
              </label>
              <input
                id="rejections"
                name="rejections"
                type="number"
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
              <label className="field-label" htmlFor="offers">
                Offers <span className="required-mark">*</span>
              </label>
              <input
                id="offers"
                name="offers"
                type="number"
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

        {/* c) Your year in moments */}
        <fieldset className="form-section">
          <legend className="section-title">Your year in moments</legend>

          <div className="field-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="hardestMonth">
                Hardest month
              </label>
              <select
                id="hardestMonth"
                name="hardestMonth"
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
              <label className="field-label" htmlFor="peakMonth">
                Peak month
              </label>
              <select
                id="peakMonth"
                name="peakMonth"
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
            <label className="field-label" htmlFor="topSkill">
              Top skill you leaned on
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

        {/* d) Your story */}
        <fieldset className="form-section">
          <legend className="section-title">Your story</legend>
          <p className="section-hint">
            Speak or type a few lines about how 2026 felt — in Urdu or English.
          </p>

          <div className="voice-controls">
            <div className="lang-toggle" role="group" aria-label="Voice language">
              <button
                type="button"
                className={`lang-pill ${language === 'en-US' ? 'lang-pill-active' : ''}`}
                onClick={() => setLanguage('en-US')}
                aria-pressed={language === 'en-US'}
              >
                English
              </button>
              <button
                type="button"
                className={`lang-pill ${language === 'ur-PK' ? 'lang-pill-active' : ''}`}
                onClick={() => setLanguage('ur-PK')}
                aria-pressed={language === 'ur-PK'}
              >
                اردو / Urdu
              </button>
            </div>

            <button
              type="button"
              className={`btn-voice ${isListening ? 'btn-voice-listening' : ''}`}
              onClick={handleToggleVoice}
              disabled={!isSupported}
              aria-pressed={isListening}
            >
              <span
                className={`voice-dot ${isListening ? 'voice-dot-pulse' : ''}`}
                aria-hidden="true"
              />
              {isListening ? 'Listening… Tap to stop' : 'Speak your story'}
            </button>
          </div>

          {!isSupported && (
            <p className="voice-note" role="status">
              Voice input is not supported in this browser. No worries — you can
              type your story below in Urdu or English.
            </p>
          )}

          {isSupported && voiceError && (
            <p className="voice-note" role="status">
              Microphone note: {voiceError}. You can keep typing below anytime.
            </p>
          )}

          <div className="field">
            <label className="field-label" htmlFor="storyText">
              Your 2026 job hunt story (optional)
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
        </fieldset>

        <div className="form-submit-bar">
          <button type="submit" className="btn btn-primary btn-submit">
            Wrap my year
          </button>
        </div>
      </form>
    </section>
  )
}
