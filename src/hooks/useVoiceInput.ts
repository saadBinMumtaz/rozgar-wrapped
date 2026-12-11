import { useState, useEffect, useRef, useCallback } from 'react'

export type VoiceLanguage = 'ur-PK' | 'en-US'

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string
  readonly confidence: number
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean
  readonly length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionResultListLike {
  readonly length: number
  [index: number]: SpeechRecognitionResultLike
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number
  readonly results: SpeechRecognitionResultListLike
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string
  readonly message?: string
}

interface SpeechRecognitionInstance {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor
  webkitSpeechRecognition?: SpeechRecognitionConstructor
}

export interface UseVoiceInputReturn {
  transcript: string
  interimTranscript: string
  isListening: boolean
  isSupported: boolean
  error: string | null
  language: VoiceLanguage
  setLanguage: (lang: VoiceLanguage) => void
  start: () => void
  stop: () => void
  reset: () => void
}

const NOT_SUPPORTED_ERROR = 'Speech recognition is not supported in this browser.'

export function useVoiceInput(
  initialLanguage: VoiceLanguage = 'en-US',
): UseVoiceInputReturn {
  const [language, setLanguageState] = useState<VoiceLanguage>(initialLanguage)
  const [transcript, setTranscript] = useState('')
  const [interimTranscript, setInterimTranscript] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [isSupported, setIsSupported] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const languageRef = useRef<VoiceLanguage>(initialLanguage)
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setLanguage = useCallback((nextLanguage: VoiceLanguage) => {
    languageRef.current = nextLanguage
    setLanguageState(nextLanguage)

    const recognition = recognitionRef.current
    if (recognition) {
      try {
        recognition.stop()
      } catch {
        // Ignore if recognition is not currently active
      }
      recognition.lang = nextLanguage
      setIsListening(false)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') {
      setIsSupported(false)
      setError(NOT_SUPPORTED_ERROR)
      return
    }

    const speechWindow = window as WindowWithSpeechRecognition
    const SpeechRecognitionCtor =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition

    if (!SpeechRecognitionCtor) {
      setIsSupported(false)
      setError(NOT_SUPPORTED_ERROR)
      return
    }

    setIsSupported(true)

    const recognition = new SpeechRecognitionCtor()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = languageRef.current

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = ''
      let finalChunk = ''

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) {
          finalChunk += result[0].transcript
        } else {
          interim += result[0].transcript
        }
      }

      if (finalChunk) {
        setTranscript((prev) => prev + finalChunk)
      }
      setInterimTranscript(interim)
    }

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return
      }
      setError(event.error || 'Speech recognition error')
      setIsListening(false)
    }

    recognition.onstart = () => {
      setIsListening(true)
    }

    recognition.onend = () => {
      setIsListening(false)
    }

    recognitionRef.current = recognition

    return () => {
      if (restartTimerRef.current !== null) {
        clearTimeout(restartTimerRef.current)
        restartTimerRef.current = null
      }
      recognition.onresult = null
      recognition.onerror = null
      recognition.onstart = null
      recognition.onend = null
      try {
        recognition.stop()
      } catch {
        // Ignore stop errors during unmount cleanup
      }
      recognitionRef.current = null
    }
  }, [])

  const start = useCallback(() => {
    const recognition = recognitionRef.current
    if (!isSupported || !recognition) {
      setError(NOT_SUPPORTED_ERROR)
      return
    }

    setError(null)
    setInterimTranscript('')
    recognition.lang = languageRef.current

    try {
      recognition.start()
      setIsListening(true)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to start speech recognition'

      if (message.includes('already started')) {
        try {
          recognition.stop()
          restartTimerRef.current = setTimeout(() => {
            restartTimerRef.current = null
            if (!recognitionRef.current) return
            try {
              recognitionRef.current.start()
              setIsListening(true)
            } catch (restartErr) {
              const restartMessage =
                restartErr instanceof Error
                  ? restartErr.message
                  : 'Failed to restart speech recognition'
              setError(restartMessage)
              setIsListening(false)
            }
          }, 100)
        } catch {
          setError(message)
          setIsListening(false)
        }
      } else {
        setError(message)
        setIsListening(false)
      }
    }
  }, [isSupported])

  const stop = useCallback(() => {
    if (restartTimerRef.current !== null) {
      clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }
    const recognition = recognitionRef.current
    if (recognition) {
      try {
        recognition.stop()
      } catch {
        // Ignore if already stopped
      }
      setIsListening(false)
    }
  }, [])

  const reset = useCallback(() => {
    setTranscript('')
    setInterimTranscript('')
    setError(null)
  }, [])

  return {
    transcript,
    interimTranscript,
    isListening,
    isSupported,
    error,
    language,
    setLanguage,
    start,
    stop,
    reset,
  }
}

export default useVoiceInput
