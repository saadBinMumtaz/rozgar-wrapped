import { useEffect, useRef, useState } from 'react'
import { useVoiceInput } from '../hooks/useVoiceInput'
import type { PressStageEvent, WrappedFormInput } from '../types/wrapped'
import { indefiniteArticle, pluralLabel } from '../utils/format'
import { MONTHLY_CSV_TEMPLATE, parseMonthlyCsv } from '../utils/monthlyCsv'
import {
  clearStoredPhoto,
  getStoredPhoto,
  halftoneFromFile,
  storePhoto,
} from '../utils/halftone'
import { playStampThud, unlockAudio } from '../utils/sound'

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
  isGenerating?: boolean
  pressStages?: PressStageEvent[]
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

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function CreateForm({
  onBack,
  onSubmit,
  initialValues,
  isGenerating = false,
  pressStages = [],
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
  const [photoFilename, setPhotoFilename] = useState<string>('')
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [csvErrors, setCsvErrors] = useState<string[]>([])
  const [csvStatus, setCsvStatus] = useState<string | null>(null)
  const [elapsedSec, setElapsedSec] = useState(0)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const csvInputRef = useRef<HTMLInputElement | null>(null)
  const errorBoxRef = useRef<HTMLDivElement | null>(null)
  const submitErrorRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!submitError) return
    window.requestAnimationFrame(() => {
      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      submitErrorRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'center',
      })
      submitErrorRef.current?.focus()
    })
  }, [submitError])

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

  useEffect(() => {
    if (isGenerating) {
      playStampThud()
    }
  }, [isGenerating])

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

  const handleVoiceButton = (targetLang: 'en-US' | 'ur-PK') => {
    if (!isSupported) return
    if (isListening && language === targetLang) {
      stop()
      return
    }
    if (language !== targetLang) {
      setLanguage(targetLang)
      window.setTimeout(() => start(), 60)
    } else {
      start()
    }
  }

  const updateMonthly = (month: number, col: 0 | 1, value: string) => {
    setMonthlyRows((prev) => {
      const next = prev.map((row, n) =>
        n === month ? (col === 0 ? [value, row[1]] : [row[0], value]) : row,
      ) as Array<[string, string]>
      const anyEntered = next.some(
        (r) => r[0].trim() !== '' || r[1].trim() !== '',
      )
      if (anyEntered) {
        const sumCol = (c: 0 | 1) =>
          next.reduce((acc, r) => {
            const n = Math.trunc(Number(r[c]))
            return acc + (Number.isFinite(n) && n > 0 ? Math.min(100000, n) : 0)
          }, 0)
        setForm((f) => ({
          ...f,
          applications: String(sumCol(0)),
          interviews: String(sumCol(1)),
        }))
        setErrors((errPrev) => ({
          ...errPrev,
          applications: undefined,
          interviews: undefined,
        }))
      }
      return next
    })
  }

  const handleDownloadCsvTemplate = () => {
    const blob = new Blob([MONTHLY_CSV_TEMPLATE], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'rozgar-times-monthly-template.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleCsvUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setCsvErrors([])
    setCsvStatus(null)
    try {
      const text = await file.text()
      const parsed = parseMonthlyCsv(text)
      if (!parsed.ok) {
        setCsvErrors(parsed.errors)
        return
      }
      setMonthlyRows(parsed.rows)
      setForm((prev) => ({
        ...prev,
        applications: String(parsed.totalApplications),
        interviews: String(parsed.totalInterviews),
        offers:
          parsed.totalOffers !== null ? String(parsed.totalOffers) : prev.offers,
      }))
      setErrors((prev) => ({
        ...prev,
        applications: undefined,
        interviews: undefined,
        offers: parsed.totalOffers !== null ? undefined : prev.offers,
      }))
      setCsvStatus(
        `Loaded ${parsed.rowsLoaded} ${pluralLabel(parsed.rowsLoaded, 'month', 'months')} from ${file.name}. Totals updated — you can still edit any row below.`,
      )
    } catch {
      setCsvErrors(['Could not read that CSV file. Please try again.'])
    }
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
      setPhotoFilename(file.name)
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
    setPhotoFilename('')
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
      nextErrors.displayName = 'Please write your name.'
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
      window.requestAnimationFrame(() => {
        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
        errorBoxRef.current?.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'nearest',
        })
      })
      return
    }

    if (isListening) {
      stop()
    }

    unlockAudio()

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

    onSubmit?.(payload)
  }

  const proofApps = Number(form.applications) || 0
  const proofInts = Number(form.interviews) || 0
  const proofRejs = Number(form.rejections) || 0
  const proofOffers = Number(form.offers) || 0
  const proofName = form.displayName.trim() || 'Your Name'
  const trimmedRole = form.role.trim()
  const trimmedDream = form.dreamRole.trim()
  const roleArticle = indefiniteArticle(trimmedRole)
  const dreamArticle = indefiniteArticle(trimmedDream)
  const proofSkill = form.topSkill.trim() || 'steady persistence'
  const proofWantedLine = trimmedDream
    ? `Wanted: a chance as ${dreamArticle} ${trimmedDream}. Brings ${proofSkill}. Still knocking.`
    : `Wanted: a chance in the next role. Brings ${proofSkill}. Still knocking.`

  const errorList = Object.values(errors).filter(Boolean)

  return (
    <section className="letter-create-wrap">
      <div className="letter-paper-sheet">
        {/* Masthead linking home */}
        <header className="letter-sheet-header">
          <div className="times-dateline-bar">
            <span>Write to The Rozgar Times</span>
            <span className="times-dateline-mid">Lahore, December 2026</span>
            <button
              type="button"
              className="times-square-control"
              onClick={onBack}
            >
              ← Front page
            </button>
          </div>
          <a
            href="/"
            className="letter-masthead-link"
            onClick={(e) => {
              e.preventDefault()
              onBack()
            }}
          >
            The Rozgar Times
          </a>
          <div className="times-double-rule" aria-hidden="true" />
        </header>

        {submitError && (
          <div
            ref={submitErrorRef}
            className="letter-notice"
            role="alert"
            tabIndex={-1}
          >
            <p className="letter-notice-title">Notice from the press</p>
            <p>{submitError}</p>
            {onRetry && (
              <button
                type="button"
                className="times-sheet-btn times-sheet-btn-compact"
                onClick={onRetry}
              >
                Try again
              </button>
            )}
          </div>
        )}

        <div className="letter-two-col">
          {/* Left column: Letter to the Editor */}
          <form className="letter-form" onSubmit={handleSubmit} noValidate>
            <p className="letter-salutation">Dear Editor,</p>

            <p className="letter-para">
              My name is{' '}
              <input
                id="displayName"
                name="displayName"
                type="text"
                className="letter-blank letter-blank-md"
                placeholder="your name*"
                aria-label="Your name (required)"
                maxLength={60}
                value={form.displayName}
                onChange={(e) => updateField('displayName', e.target.value)}
                aria-invalid={Boolean(errors.displayName)}
                disabled={isGenerating}
              />
              {'. '}I am {roleArticle}{' '}
              <input
                id="role"
                name="role"
                type="text"
                className="letter-blank letter-blank-md"
                placeholder="current role"
                aria-label="Current role"
                maxLength={80}
                value={form.role}
                onChange={(e) => updateField('role', e.target.value)}
                disabled={isGenerating}
              />{' '}
              and I want to become {dreamArticle}{' '}
              <input
                id="dreamRole"
                name="dreamRole"
                type="text"
                className="letter-blank letter-blank-md"
                placeholder="dream role"
                aria-label="Dream role"
                maxLength={80}
                value={form.dreamRole}
                onChange={(e) => updateField('dreamRole', e.target.value)}
                disabled={isGenerating}
              />
              .
            </p>

            <p className="letter-para">
              This year I sent{' '}
              <input
                id="applications"
                name="applications"
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                className="letter-blank letter-blank-num"
                placeholder="0*"
                aria-label="Applications sent (required)"
                value={form.applications}
                onChange={(e) => updateField('applications', e.target.value)}
                aria-invalid={Boolean(errors.applications)}
                disabled={isGenerating}
              />{' '}
              {pluralLabel(proofApps, 'application', 'applications')}. They
              brought{' '}
              <input
                id="interviews"
                name="interviews"
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                className="letter-blank letter-blank-num"
                placeholder="0*"
                aria-label="Interviews (required)"
                value={form.interviews}
                onChange={(e) => updateField('interviews', e.target.value)}
                aria-invalid={Boolean(errors.interviews)}
                disabled={isGenerating}
              />{' '}
              {pluralLabel(proofInts, 'interview', 'interviews')},{' '}
              <input
                id="rejections"
                name="rejections"
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                className="letter-blank letter-blank-num"
                placeholder="0*"
                aria-label="Rejections (required)"
                value={form.rejections}
                onChange={(e) => updateField('rejections', e.target.value)}
                aria-invalid={Boolean(errors.rejections)}
                disabled={isGenerating}
              />{' '}
              {pluralLabel(proofRejs, 'rejection', 'rejections')} and{' '}
              <input
                id="offers"
                name="offers"
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                className="letter-blank letter-blank-num"
                placeholder="0*"
                aria-label="Offers (required)"
                value={form.offers}
                onChange={(e) => updateField('offers', e.target.value)}
                aria-invalid={Boolean(errors.offers)}
                disabled={isGenerating}
              />{' '}
              {pluralLabel(proofOffers, 'offer', 'offers')}.
            </p>

            <p className="letter-para">
              The hardest month was{' '}
              <select
                id="hardestMonth"
                name="hardestMonth"
                className="letter-blank letter-blank-select"
                aria-label="Hardest month"
                value={form.hardestMonth}
                onChange={(e) => updateField('hardestMonth', e.target.value)}
                disabled={isGenerating}
              >
                <option value="">choose</option>
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>{' '}
              and the best was{' '}
              <select
                id="peakMonth"
                name="peakMonth"
                className="letter-blank letter-blank-select"
                aria-label="Best month"
                value={form.peakMonth}
                onChange={(e) => updateField('peakMonth', e.target.value)}
                disabled={isGenerating}
              >
                <option value="">choose</option>
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              . The skill I lean on is{' '}
              <input
                id="topSkill"
                name="topSkill"
                type="text"
                className="letter-blank letter-blank-md"
                placeholder="top skill"
                aria-label="Top skill"
                maxLength={80}
                value={form.topSkill}
                onChange={(e) => updateField('topSkill', e.target.value)}
                disabled={isGenerating}
              />
              .
            </p>

            <p className="letter-required-note">
              Blanks marked with * are required before going to press.
            </p>

            {/* Story on ruled lines + two voice buttons */}
            <div className="letter-story-block">
              <div className="letter-voice-row">
                <button
                  type="button"
                  className={`times-sheet-btn times-sheet-btn-compact ${
                    isListening && language === 'en-US'
                      ? 'times-sheet-btn-primary'
                      : ''
                  }`}
                  onClick={() => handleVoiceButton('en-US')}
                  disabled={!isSupported || isGenerating}
                  aria-pressed={isListening && language === 'en-US'}
                >
                  {isListening && language === 'en-US'
                    ? `Stop (${formatElapsed(elapsedSec)})`
                    : 'Speak in English'}
                </button>
                <button
                  type="button"
                  className={`times-sheet-btn times-sheet-btn-compact letter-urdu-btn ${
                    isListening && language === 'ur-PK'
                      ? 'times-sheet-btn-primary'
                      : ''
                  }`}
                  onClick={() => handleVoiceButton('ur-PK')}
                  disabled={!isSupported || isGenerating}
                  aria-pressed={isListening && language === 'ur-PK'}
                  lang="ur"
                >
                  {isListening && language === 'ur-PK'
                    ? `Stop (${formatElapsed(elapsedSec)})`
                    : 'اردو میں بولیں'}
                </button>
              </div>

              {!isSupported && (
                <p className="letter-voice-note" role="status">
                  Voice dictation is not supported in this browser. You can type
                  your story below in English or Urdu.
                </p>
              )}

              {isSupported && voiceError && (
                <p className="letter-voice-note" role="status">
                  Microphone could not start ({voiceError}). You can type your
                  story below instead.
                </p>
              )}

              <textarea
                id="storyText"
                name="storyText"
                dir="auto"
                rows={4}
                maxLength={2000}
                className="letter-ruled-textarea"
                placeholder="The rest of my story..."
                aria-label="The rest of your story"
                value={form.storyText}
                onChange={(e) => updateField('storyText', e.target.value)}
                disabled={isGenerating}
              />

              {isListening && interimTranscript && (
                <p className="letter-interim" aria-live="polite">
                  Hearing: {interimTranscript}
                </p>
              )}

              <p className="letter-privacy">
                Your voice is transcribed in your browser. Only the text you
                keep is saved with your edition.
              </p>
            </div>

            {/* Printed enclosures: Monthly numbers & Halftone photo */}
            <div className="letter-enclosures">
              <h2 className="letter-enclosure-heading">
                Enclosures (optional)
              </h2>

              <details className="monthly-details">
                <summary className="monthly-summary mono-label">
                  MONTHLY NUMBERS TABLE (12 MONTHS)
                </summary>
                <p className="letter-enclosure-note">
                  Enter the months you remember, or upload a CSV (parsed in your
                  browser). Blank months count as zero; editing monthly rows
                  updates your totals live.
                </p>

                <div className="monthly-csv-bar">
                  <input
                    ref={csvInputRef}
                    id="monthlyCsv"
                    type="file"
                    accept=".csv,text/csv"
                    className="sr-only-file"
                    onChange={(e) => void handleCsvUpload(e)}
                    disabled={isGenerating}
                  />
                  <button
                    type="button"
                    className="times-sheet-btn times-sheet-btn-compact"
                    onClick={() => csvInputRef.current?.click()}
                    disabled={isGenerating}
                  >
                    Upload monthly CSV
                  </button>
                  <button
                    type="button"
                    className="times-sheet-btn times-sheet-btn-compact"
                    onClick={handleDownloadCsvTemplate}
                    disabled={isGenerating}
                  >
                    Download CSV template
                  </button>
                </div>

                <p className="monthly-csv-help">
                  Columns: <code>month, applications, interviews</code> (
                  <code>offers</code>, <code>replies</code> optional). Example:{' '}
                  <code>October,31,5,1,8</code>
                </p>

                {csvStatus && (
                  <p className="monthly-csv-status" role="status">
                    {csvStatus}
                  </p>
                )}

                {csvErrors.length > 0 && (
                  <div className="monthly-csv-errors" role="alert">
                    {csvErrors.map((errMsg) => (
                      <p key={errMsg}>{errMsg}</p>
                    ))}
                  </div>
                )}

                <div
                  className="monthly-grid"
                  role="group"
                  aria-label="Monthly numbers"
                >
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
                        className="letter-table-input"
                        aria-label={`${month} applications`}
                        value={monthlyRows[n][0]}
                        onChange={(e) => updateMonthly(n, 0, e.target.value)}
                        disabled={isGenerating}
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100000}
                        step={1}
                        placeholder="0"
                        className="letter-table-input"
                        aria-label={`${month} interviews`}
                        value={monthlyRows[n][1]}
                        onChange={(e) => updateMonthly(n, 1, e.target.value)}
                        disabled={isGenerating}
                      />
                    </div>
                  ))}
                </div>
              </details>

              <div className="letter-photo-enclosure">
                <input
                  ref={fileInputRef}
                  id="frontPhoto"
                  type="file"
                  accept="image/*"
                  className="sr-only-file"
                  onChange={handlePhoto}
                  disabled={photoBusy || isGenerating}
                />
                <div className="letter-photo-bar">
                  <button
                    type="button"
                    className="times-sheet-btn times-sheet-btn-compact"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={photoBusy || isGenerating}
                  >
                    {photoBusy
                      ? 'Converting to halftone…'
                      : photo
                        ? 'Change front-page photo'
                        : 'Attach front-page photo'}
                  </button>
                  <span className="letter-photo-filename">
                    {photoFilename || (photo ? 'Halftone photo ready' : 'Kept on this device only')}
                  </span>
                </div>
                {photoError && (
                  <p className="letter-voice-note" role="alert">
                    {photoError}
                  </p>
                )}
                {photo && (
                  <div className="halftone-preview">
                    <img
                      src={photo}
                      alt="Halftone preview of your front-page photo"
                    />
                    <button
                      type="button"
                      className="times-sheet-btn times-sheet-btn-compact"
                      onClick={handleRemovePhoto}
                      disabled={isGenerating}
                    >
                      Remove photo
                    </button>
                  </div>
                )}
              </div>
            </div>

            {errorList.length > 0 && (
              <div
                ref={errorBoxRef}
                className="letter-errors"
                role="alert"
                tabIndex={-1}
              >
                {errorList.map((msg) => (
                  <p key={msg}>{msg}</p>
                ))}
              </div>
            )}

            <button
              type="submit"
              className="times-sheet-btn times-sheet-btn-primary letter-submit-btn"
              disabled={isGenerating}
            >
              {isGenerating ? 'Printing your edition...' : 'Send to press'}
            </button>
          </form>

          {/* Right column: Sticky Ad Proof aside */}
          <aside className="ad-proof-aside" aria-label="Live classified ad proof">
            <div className="ad-proof-box">
              <p className="ad-proof-heading">Your ad, as it will read</p>
              <div className="times-hairline" aria-hidden="true" />
              <h2 className="ad-proof-name">{proofName}</h2>
              {form.role.trim() && (
                <p className="ad-proof-role">{form.role.trim()}</p>
              )}
              <p className="ad-proof-hand">{proofWantedLine}</p>
              <div className="times-hairline" aria-hidden="true" />
              <p className="ad-proof-numbers">
                {proofApps.toLocaleString()}{' '}
                {pluralLabel(proofApps, 'application', 'applications')} &middot;{' '}
                {proofInts.toLocaleString()}{' '}
                {pluralLabel(proofInts, 'interview', 'interviews')} &middot;{' '}
                {proofRejs.toLocaleString()}{' '}
                {pluralLabel(proofRejs, 'rejection', 'rejections')} &middot;{' '}
                {proofOffers.toLocaleString()}{' '}
                {pluralLabel(proofOffers, 'offer', 'offers')}
              </p>

              {isGenerating && (
                <div className="sent-to-press-stamp" role="status">
                  SENT TO PRESS
                </div>
              )}
            </div>

            {isGenerating && (
              <div className="press-room-log" role="status" aria-live="polite">
                <p className="press-room-title mono-label">PRESS ROOM</p>
                <ol className="press-room-steps">
                  {pressStages.length === 0 ? (
                    <li className="press-room-step press-room-step-active">
                      <span className="press-room-label">
                        Connecting to the press…
                      </span>
                    </li>
                  ) : (
                    pressStages.map((s, idx) => {
                      const isCurrent = idx === pressStages.length - 1
                      return (
                        <li
                          key={`${s.stage}-${idx}`}
                          className={`press-room-step ${
                            isCurrent ? 'press-room-step-active' : 'press-room-step-done'
                          }`}
                        >
                          <span className="press-room-label">{s.label}</span>
                          {s.detail && (
                            <span className="press-room-detail mono-label">
                              {s.detail}
                            </span>
                          )}
                        </li>
                      )
                    })
                  )}
                </ol>
              </div>
            )}
          </aside>
        </div>
      </div>
    </section>
  )
}
