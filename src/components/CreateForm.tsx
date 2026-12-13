import { useEffect, useRef, useState } from 'react'
import { useVoiceInput } from '../hooks/useVoiceInput'
import type { PressStageEvent, WrappedFormInput } from '../types/wrapped'
import { indefiniteArticle, pluralLabel } from '../utils/format'
import { MONTHLY_CSV_TEMPLATE, parseMonthlyCsv } from '../utils/monthlyCsv'
import WantedPenPrelude from './WantedPenPrelude'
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
  if (!/^\d+$/.test(trimmed)) {
    return {
      value: null,
      error: `${label} must be a non-negative whole number (no decimals or signs).`,
    }
  }
  const num = Number(trimmed)
  if (!Number.isSafeInteger(num) || num < 0) {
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
  const [monthlySyncPrompt, setMonthlySyncPrompt] = useState<{
    apps: number
    ints: number
    offers: number | null
  } | null>(null)
  const [confirmUnusualCounts, setConfirmUnusualCounts] = useState(false)
  const [confirmSameMonth, setConfirmSameMonth] = useState(false)
  const [isPublic, setIsPublic] = useState<boolean>(
    Boolean(initialValues?.isPublic),
  )
  const [elapsedSec, setElapsedSec] = useState(0)
  const [showPrelude, setShowPrelude] = useState<boolean>(() => {
    if (initialValues?.displayName || submitError) return false
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return false
    }
    return true
  })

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

  const applyMonthlyTotals = (
    appsSum: number,
    intsSum: number,
    offersSum: number | null,
  ) => {
    setForm((prev) => ({
      ...prev,
      applications: String(appsSum),
      interviews: String(intsSum),
      offers: offersSum !== null ? String(offersSum) : prev.offers,
    }))
    setErrors((prev) => ({
      ...prev,
      applications: undefined,
      interviews: undefined,
      offers: offersSum !== null ? undefined : prev.offers,
    }))
    setMonthlySyncPrompt(null)
  }

  const reconcileMonthlySums = (
    rows: Array<[string, string]>,
    offersSum: number | null = null,
  ) => {
    const anyEntered = rows.some(
      (r) => r[0].trim() !== '' || r[1].trim() !== '',
    )
    if (!anyEntered) {
      setMonthlySyncPrompt(null)
      return
    }
    const sumCol = (c: 0 | 1) =>
      rows.reduce((acc, r) => {
        if (!/^\d+$/.test(r[c].trim())) return acc
        const n = Number(r[c].trim())
        return acc + (Number.isSafeInteger(n) ? Math.min(100000, n) : 0)
      }, 0)
    const appsSum = sumCol(0)
    const intsSum = sumCol(1)
    const hasExistingTotals =
      form.applications.trim() !== '' || form.interviews.trim() !== ''
    const matchesExisting =
      Number(form.applications.trim()) === appsSum &&
      Number(form.interviews.trim()) === intsSum

    if (!hasExistingTotals || matchesExisting) {
      applyMonthlyTotals(appsSum, intsSum, offersSum)
    } else {
      // Warn before overwriting user-typed totals
      setMonthlySyncPrompt({ apps: appsSum, ints: intsSum, offers: offersSum })
    }
  }

  const updateMonthly = (month: number, col: 0 | 1, value: string) => {
    setMonthlyRows((prev) => {
      const next = prev.map((row, n) =>
        n === month ? (col === 0 ? [value, row[1]] : [row[0], value]) : row,
      ) as Array<[string, string]>
      reconcileMonthlySums(next)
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
      reconcileMonthlySums(parsed.rows, parsed.totalOffers)
      setCsvStatus(
        `Loaded ${parsed.rowsLoaded} ${pluralLabel(parsed.rowsLoaded, 'month', 'months')} from ${file.name}. You can still edit any row below.`,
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

    // Validate monthly table cells strictly (non-negative whole numbers <= 100,000)
    for (let m = 0; m < monthlyRows.length; m++) {
      for (const [colIdx, colName] of [
        [0, 'applications'],
        [1, 'interviews'],
      ] as const) {
        const rawCell = monthlyRows[m][colIdx].trim()
        if (rawCell === '') continue
        if (!/^\d+$/.test(rawCell) || Number(rawCell) > 100000) {
          nextErrors.applications = `${MONTHS[m]} ${colName} must be a whole number between 0 and 100,000.`
          break
        }
      }
      if (nextErrors.applications) break
    }

    const appsVal = apps.value ?? 0
    const intsVal = ints.value ?? 0
    const rejsVal = rejs.value ?? 0
    const offsVal = offs.value ?? 0
    const unusualCounts =
      intsVal > appsVal || offsVal > appsVal || rejsVal > appsVal
    const sameMonth =
      Boolean(form.hardestMonth) &&
      Boolean(form.peakMonth) &&
      form.hardestMonth === form.peakMonth

    if (unusualCounts && !confirmUnusualCounts) {
      nextErrors.interviews =
        'Interviews, rejections, or offers exceed applications. Fix the figures or tick the confirmation box below.'
    }
    if (sameMonth && !confirmSameMonth) {
      nextErrors.offers = `Hardest month and best month are both ${form.hardestMonth}. Choose different months or tick the confirmation box below.`
    }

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
      isPublic,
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
  const proofWantedLine =
    proofOffers > 0
      ? `Landed ${proofOffers} ${pluralLabel(proofOffers, 'offer', 'offers')}${
          trimmedDream ? ` toward ${dreamArticle} ${trimmedDream} role` : ''
        }. Brings ${proofSkill}.`
      : trimmedDream
        ? `Wanted: a chance as ${dreamArticle} ${trimmedDream}. Brings ${proofSkill}. Still knocking.`
        : `Wanted: a chance in the next role. Brings ${proofSkill}. Still knocking.`

  const requiredFilled = [
    form.displayName.trim().length > 0,
    form.applications.trim().length > 0,
    form.interviews.trim().length > 0,
    form.rejections.trim().length > 0,
    form.offers.trim().length > 0,
  ].filter(Boolean).length

  const hasUnusualCounts =
    proofInts > proofApps || proofOffers > proofApps || proofRejs > proofApps
  const hasSameMonth =
    Boolean(form.hardestMonth) &&
    Boolean(form.peakMonth) &&
    form.hardestMonth === form.peakMonth

  const errorList = Object.values(errors).filter(Boolean)

  return (
    <section className="letter-create-wrap">
      <div className="letter-paper-sheet broadsheet-paper-surface">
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

        {showPrelude ? (
          <WantedPenPrelude onDone={() => setShowPrelude(false)} />
        ) : (
        <div className="letter-two-col">
          {/* Left column: Letter to the Editor */}
          <form className="letter-form" onSubmit={handleSubmit} noValidate>
            <div className="letter-progress-bar" aria-live="polite">
              <span className="mono-label">
                REQUIRED: {requiredFilled} / 5 FILLED
              </span>
              <span className="letter-progress-note">
                {requiredFilled === 5
                  ? 'Ready to send to press'
                  : 'Name + 4 totals required · everything else optional'}
              </span>
            </div>

            {/* Prominent Voice & CSV quick-fill bar */}
            <div
              className="letter-quickfill-bar"
              aria-label="Speak or upload CSV"
            >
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
                CSV template
              </button>
            </div>

            {!isSupported && (
              <p className="letter-voice-note" role="status">
                Voice dictation is not supported in this browser. Type your
                story below in English or Urdu.
              </p>
            )}

            {isSupported && voiceError && (
              <p className="letter-voice-note" role="status">
                Microphone could not start ({voiceError}). Type your story below
                instead.
              </p>
            )}

            {csvErrors.length > 0 && (
              <div className="monthly-csv-errors" role="alert">
                {csvErrors.map((errMsg) => (
                  <p key={errMsg}>{errMsg}</p>
                ))}
              </div>
            )}

            {csvStatus && (
              <p className="monthly-csv-status" role="status">
                {csvStatus}
              </p>
            )}

            <p className="letter-salutation">Dear Editor,</p>

            <p className="letter-para">
              My name is{' '}
              <input
                id="displayName"
                name="displayName"
                type="text"
                className="letter-blank letter-blank-md"
                placeholder="your name"
                aria-label="Your name (required)"
                maxLength={60}
                value={form.displayName}
                onChange={(e) => updateField('displayName', e.target.value)}
                aria-invalid={Boolean(errors.displayName)}
                disabled={isGenerating}
              />
              <span className="letter-req-star" aria-hidden="true">*</span>.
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
                placeholder="0"
                aria-label="Applications sent (required)"
                value={form.applications}
                onChange={(e) => updateField('applications', e.target.value)}
                aria-invalid={Boolean(errors.applications)}
                disabled={isGenerating}
              />
              <span className="letter-req-star" aria-hidden="true">*</span>{' '}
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
                placeholder="0"
                aria-label="Interviews (required)"
                value={form.interviews}
                onChange={(e) => updateField('interviews', e.target.value)}
                aria-invalid={Boolean(errors.interviews)}
                disabled={isGenerating}
              />
              <span className="letter-req-star" aria-hidden="true">*</span>{' '}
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
                placeholder="0"
                aria-label="Rejections (required)"
                value={form.rejections}
                onChange={(e) => updateField('rejections', e.target.value)}
                aria-invalid={Boolean(errors.rejections)}
                disabled={isGenerating}
              />
              <span className="letter-req-star" aria-hidden="true">*</span>{' '}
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
                placeholder="0"
                aria-label="Offers (required)"
                value={form.offers}
                onChange={(e) => updateField('offers', e.target.value)}
                aria-invalid={Boolean(errors.offers)}
                disabled={isGenerating}
              />
              <span className="letter-req-star" aria-hidden="true">*</span>{' '}
              {pluralLabel(proofOffers, 'offer', 'offers')}.
            </p>

            {/* Story on ruled lines */}
            <div className="letter-story-block">
              <textarea
                id="storyText"
                name="storyText"
                dir="auto"
                rows={3}
                maxLength={2000}
                className="letter-ruled-textarea"
                placeholder="Speak above or write your story in English or Urdu (optional)..."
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
                Speech-to-text runs in your browser. Any story text you keep
                here is sent with your edition when you print; your story is
                never shown in the public gallery.
              </p>
            </div>

            {/* Optional details folded cleanly */}
            <div className="letter-enclosures">
              <details className="monthly-details">
                <summary className="monthly-summary mono-label">
                  OPTIONAL: ROLE, DREAM ROLE, SKILL &amp; KEY MONTHS
                </summary>
                <p className="letter-para">
                  I am {roleArticle}{' '}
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
                  .
                </p>
              </details>

              <details className="monthly-details">
                <summary className="monthly-summary mono-label">
                  OPTIONAL: MONTHLY NUMBERS TABLE (12 MONTHS)
                </summary>
                <p className="letter-enclosure-note">
                  Edit the 12 months by hand, or use Upload monthly CSV above
                  (header: <code>month,applications,interviews</code>; example:{' '}
                  <code>October,31,5</code>; max 12 rows).
                </p>

                {monthlySyncPrompt && (
                  <div className="monthly-sync-warning" role="status">
                    <p>
                      Monthly rows total{' '}
                      <strong>
                        {monthlySyncPrompt.apps.toLocaleString()} applications
                      </strong>{' '}
                      and{' '}
                      <strong>
                        {monthlySyncPrompt.ints.toLocaleString()} interviews
                      </strong>
                      , which differs from your typed totals above.
                    </p>
                    <div className="monthly-sync-actions">
                      <button
                        type="button"
                        className="times-sheet-btn times-sheet-btn-compact"
                        onClick={() =>
                          applyMonthlyTotals(
                            monthlySyncPrompt.apps,
                            monthlySyncPrompt.ints,
                            monthlySyncPrompt.offers,
                          )
                        }
                      >
                        Update totals to match monthly sum
                      </button>
                      <button
                        type="button"
                        className="times-sheet-btn times-sheet-btn-compact"
                        onClick={() => setMonthlySyncPrompt(null)}
                      >
                        Keep my typed totals
                      </button>
                    </div>
                  </div>
                )}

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

            {(hasUnusualCounts || hasSameMonth) && (
              <div className="letter-confirm-box" role="region" aria-label="Confirm unusual figures">
                {hasUnusualCounts && (
                  <label className="letter-confirm-label">
                    <input
                      type="checkbox"
                      checked={confirmUnusualCounts}
                      onChange={(e) =>
                        setConfirmUnusualCounts(e.target.checked)
                      }
                      disabled={isGenerating}
                    />
                    <span>
                      Interviews, rejections, or offers exceed applications —
                      confirm these figures are intentional.
                    </span>
                  </label>
                )}
                {hasSameMonth && (
                  <label className="letter-confirm-label">
                    <input
                      type="checkbox"
                      checked={confirmSameMonth}
                      onChange={(e) => setConfirmSameMonth(e.target.checked)}
                      disabled={isGenerating}
                    />
                    <span>
                      Hardest month and best month are both {form.hardestMonth}{' '}
                      — confirm this is intentional.
                    </span>
                  </label>
                )}
              </div>
            )}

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

            <fieldset
              className="letter-visibility-box"
              disabled={isGenerating}
            >
              <legend className="mono-label">ARCHIVE VISIBILITY</legend>
              <label className="letter-visibility-opt">
                <input
                  type="radio"
                  name="archiveVisibility"
                  checked={!isPublic}
                  onChange={() => setIsPublic(false)}
                />
                <span>
                  <strong>Link only (default)</strong> — unlisted; only people
                  you share the link with can view it. Excluded from Recent
                  Editions and public archive counts.
                </span>
              </label>
              <label className="letter-visibility-opt">
                <input
                  type="radio"
                  name="archiveVisibility"
                  checked={isPublic}
                  onChange={() => setIsPublic(true)}
                />
                <span>
                  <strong>Public archive</strong> — listed in Recent Editions
                  and counted in the live archive ledger.
                </span>
              </label>
            </fieldset>

            <p className="letter-consent-notice">
              Printing sends your figures and story to Netlify AI Gateway
              (gpt-5.4-mini) for your persona, letter, and career brief, and
              saves your edition in Netlify Database so your share link works.
              Retention: editions stay stored until you delete them from this
              browser using your local owner key. Optional photos never leave
              this device.
            </p>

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
        )}
      </div>
    </section>
  )
}
