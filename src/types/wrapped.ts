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
  is_public?: boolean
}

export interface WrappedResponse {
  slug: string
  entry: WrappedEntry
  narrative: WrappedNarrative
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
  avgApplications: number
  avgInterviews: number
}
