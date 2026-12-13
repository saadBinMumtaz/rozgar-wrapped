export interface WrappedFormInput {
  displayName: string
  role: string
  dreamRole: string
  applications: number
  interviews: number
  rejections: number
  offers: number
  hardestMonth: string
  peakMonth: string
  topSkill: string
  storyText: string
  /** Optional 12 pairs of [applications, interviews], January to December. */
  monthly?: MonthlyPair[] | null
  /** Public archive listing opt-in; defaults to false (link only). */
  isPublic?: boolean
}

export type MonthlyPair = [number, number]

export interface CareerAnalytics {
  applications: number
  interviews: number
  rejections: number
  offers: number
  noResponseCount: number
  responseCount: number
  responseRatePct: number | null
  interviewRatePct: number | null
  offerRatePct: number | null
  offerPerAppPct: number | null
  silenceRatePct: number | null
  bestMonthByReturn: {
    month: string
    applications: number
    interviews: number
    returnRatePct: number
    source: 'monthly_data' | 'user_marked'
  } | null
  slowestMonth: {
    month: string
    applications: number
    interviews: number
    source: 'monthly_data' | 'user_marked'
  } | null
  monthlyTrend: 'rising' | 'steady' | 'cooling' | 'no_monthly_data'
  monthlyTrendDetail: string
  funnel: {
    applications: number
    responses: number
    interviews: number
    offers: number
    biggestDropStage:
      | 'application_to_interview'
      | 'interview_to_offer'
      | 'volume'
      | 'none'
    biggestDropDetail: string
  }
}

export interface CareerPrescriptionItem {
  title: string
  category:
    | 'targeted_applications'
    | 'skill_proof_project'
    | 'referral_outreach'
  action: string
  evidenceMetric: string
}

export interface CareerReport {
  analytics: CareerAnalytics
  xrayInterpretation: string
  xrayEvidence: string
  skillGapNote: string
  skillGapEvidence: string
  autopsyHypothesis: string
  autopsyEvidence: string
  prescriptions: CareerPrescriptionItem[]
  validatedByModel: boolean
  rejectedReasons?: string[]
}

export interface WrappedNarrative {
  persona: string
  personaLine: string
  urduLine?: string
  numbersLine: string
  ratioLine: string
  peakLine: string
  letter: string
  nextMove: string
  careerReport?: CareerReport
}

export interface WrappedEntry {
  id?: string
  slug: string
  created_at?: string
  display_name: string
  role: string | null
  dream_role: string | null
  applications: number
  interviews: number
  rejections: number
  offers: number
  hardest_month: string | null
  peak_month: string | null
  top_skill: string | null
  persona: string
  narrative: WrappedNarrative
  monthly_data?: MonthlyPair[] | null
  is_public?: boolean
}

export interface WrappedResponse {
  slug: string
  entry: WrappedEntry
  narrative: WrappedNarrative
  usedFallback?: boolean
  editionNumber?: number | null
  archiveTotal?: number | null
  archivePercentile?: number | null
  deleteToken?: string
}

export interface PressStageEvent {
  stage: 'setting' | 'writing' | 'fallback' | 'archiving' | 'done'
  label: string
  detail?: string
}

export interface GalleryItem {
  display_name: string
  role: string | null
  persona: string
  applications: number
  interviews: number
  slug: string
  created_at: string
}

export interface WrappedStats {
  total: number
  totalApplications?: number
  avgApplications: number
  avgInterviews: number
}

export interface JobListing {
  title: string
  company: string
  location: string
  url: string
  source: string
  fitReason?: string
  postedAt?: string
}

export interface JobClassifiedsResponse {
  source: string | null
  cachedAt: string | null
  cachedFallback?: boolean
  isSample?: boolean
  listings: JobListing[]
}
