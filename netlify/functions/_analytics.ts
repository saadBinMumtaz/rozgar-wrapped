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

export interface AnalyticsInput {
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
  monthly: Array<[number, number]> | null
}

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

function roundPct(num: number, den: number): number | null {
  if (den <= 0) return null
  return Math.round((num / den) * 1000) / 10
}

export function computeCareerAnalytics(input: AnalyticsInput): CareerAnalytics {
  const apps = Math.max(0, Math.trunc(input.applications))
  const interviews = Math.max(0, Math.trunc(input.interviews))
  const rejections = Math.max(0, Math.trunc(input.rejections))
  const offers = Math.max(0, Math.trunc(input.offers))

  // Observed responses are interviews + logged rejections, capped at total applications for rate sanity
  const rawResponses = interviews + rejections
  const responseCount = apps > 0 ? Math.min(apps, rawResponses) : rawResponses
  const noResponseCount = apps > 0 ? Math.max(0, apps - responseCount) : 0

  const responseRatePct = roundPct(responseCount, apps)
  const interviewRatePct = roundPct(Math.min(apps, interviews), apps)
  const offerRatePct = roundPct(Math.min(interviews, offers), interviews)
  const offerPerAppPct = roundPct(Math.min(apps, offers), apps)
  const silenceRatePct = roundPct(noResponseCount, apps)

  let bestMonthByReturn: CareerAnalytics['bestMonthByReturn'] = null
  let slowestMonth: CareerAnalytics['slowestMonth'] = null
  let monthlyTrend: CareerAnalytics['monthlyTrend'] = 'no_monthly_data'
  let monthlyTrendDetail =
    'No month-by-month ledger was submitted; trend is not computed.'

  if (input.monthly && input.monthly.length === 12) {
    let bestIdx = -1
    let bestScore = -1
    let slowIdx = -1
    let slowScore = Number.POSITIVE_INFINITY

    for (let i = 0; i < 12; i++) {
      const [mApps, mInts] = input.monthly[i]
      if (mApps > 0) {
        const ret = mInts / mApps
        // Prefer highest return rate; break ties by interview count then applications
        const score = ret * 1000 + mInts * 5 + mApps * 0.01
        if (score > bestScore) {
          bestScore = score
          bestIdx = i
        }
        const lowScore = mInts * 100 + mApps
        if (lowScore < slowScore) {
          slowScore = lowScore
          slowIdx = i
        }
      }
    }

    if (bestIdx >= 0) {
      const [bApps, bInts] = input.monthly[bestIdx]
      bestMonthByReturn = {
        month: MONTHS[bestIdx],
        applications: bApps,
        interviews: bInts,
        returnRatePct: roundPct(Math.min(bApps, bInts), bApps) ?? 0,
        source: 'monthly_data',
      }
    }
    if (slowIdx >= 0) {
      const [sApps, sInts] = input.monthly[slowIdx]
      slowestMonth = {
        month: MONTHS[slowIdx],
        applications: sApps,
        interviews: sInts,
        source: 'monthly_data',
      }
    }

    const h1Apps = input.monthly
      .slice(0, 6)
      .reduce((sum, [a]) => sum + a, 0)
    const h2Apps = input.monthly
      .slice(6, 12)
      .reduce((sum, [a]) => sum + a, 0)
    const h1Ints = input.monthly
      .slice(0, 6)
      .reduce((sum, [, c]) => sum + c, 0)
    const h2Ints = input.monthly
      .slice(6, 12)
      .reduce((sum, [, c]) => sum + c, 0)

    const h1Rate = h1Apps > 0 ? h1Ints / h1Apps : 0
    const h2Rate = h2Apps > 0 ? h2Ints / h2Apps : 0

    if (h2Ints > h1Ints && h2Rate >= h1Rate) {
      monthlyTrend = 'rising'
      monthlyTrendDetail = `Second half improved: ${h2Ints} interviews from ${h2Apps} applications (H2) vs ${h1Ints} from ${h1Apps} (H1).`
    } else if (h1Ints > h2Ints && h1Rate > h2Rate) {
      monthlyTrend = 'cooling'
      monthlyTrendDetail = `First half carried more callbacks: ${h1Ints} interviews from ${h1Apps} applications (H1) vs ${h2Ints} from ${h2Apps} (H2).`
    } else {
      monthlyTrend = 'steady'
      monthlyTrendDetail = `Steady pacing across halves: ${h1Ints} interviews in H1 (${h1Apps} apps) and ${h2Ints} in H2 (${h2Apps} apps).`
    }
  } else {
    if (input.peakMonth) {
      bestMonthByReturn = {
        month: input.peakMonth,
        applications: 0,
        interviews: 0,
        returnRatePct: 0,
        source: 'user_marked',
      }
    }
    if (input.hardestMonth) {
      slowestMonth = {
        month: input.hardestMonth,
        applications: 0,
        interviews: 0,
        source: 'user_marked',
      }
    }
  }

  let biggestDropStage: CareerAnalytics['funnel']['biggestDropStage'] = 'none'
  let biggestDropDetail = 'No applications logged yet to measure funnel drop.'

  if (apps === 0) {
    biggestDropStage = 'volume'
    biggestDropDetail = '0 applications logged in 2026.'
  } else if (interviews === 0) {
    biggestDropStage = 'application_to_interview'
    biggestDropDetail = `All ${apps} applications stopped before the interview stage (0% interview conversion).`
  } else if (offers === 0) {
    const appDropPct = Math.round(((apps - interviews) / apps) * 100)
    if (interviews >= 5) {
      biggestDropStage = 'interview_to_offer'
      biggestDropDetail = `${interviews} interviews converted to 0 offers, after ${appDropPct}% filtered out before interview.`
    } else {
      biggestDropStage = 'application_to_interview'
      biggestDropDetail = `${apps - interviews} of ${apps} applications (${appDropPct}%) did not reach an interview.`
    }
  } else {
    const appDropPct = Math.round(((apps - interviews) / apps) * 100)
    biggestDropStage = 'application_to_interview'
    biggestDropDetail = `Largest filter was application-to-interview (${appDropPct}%), while ${interviews} interviews produced ${offers} ${offers === 1 ? 'offer' : 'offers'}.`
  }

  return {
    applications: apps,
    interviews,
    rejections,
    offers,
    noResponseCount,
    responseCount,
    responseRatePct,
    interviewRatePct,
    offerRatePct,
    offerPerAppPct,
    silenceRatePct,
    bestMonthByReturn,
    slowestMonth,
    monthlyTrend,
    monthlyTrendDetail,
    funnel: {
      applications: apps,
      responses: responseCount,
      interviews,
      offers,
      biggestDropStage,
      biggestDropDetail,
    },
  }
}

export function buildDeterministicCareerReport(
  input: AnalyticsInput,
  analytics: CareerAnalytics,
): CareerReport {
  const role = input.role || 'your current role'
  const dream = input.dreamRole || input.role || 'your target role'
  const skill = input.topSkill || 'your primary skill'

  const intRateText =
    analytics.interviewRatePct !== null
      ? `${analytics.interviewRatePct}%`
      : 'n/a'
  const respRateText =
    analytics.responseRatePct !== null ? `${analytics.responseRatePct}%` : 'n/a'
  const silenceText =
    analytics.silenceRatePct !== null ? `${analytics.silenceRatePct}%` : 'n/a'
  const offerRateText =
    analytics.offerRatePct !== null ? `${analytics.offerRatePct}%` : 'n/a'

  const xrayInterpretation =
    analytics.offers > 0
      ? `Observed conversion reached ${intRateText} at the interview gate and closed ${analytics.offers} ${analytics.offers === 1 ? 'offer' : 'offers'} (${offerRateText} of interviews).`
      : analytics.interviews > 0
        ? `Applications reached interviews at ${intRateText} (${analytics.interviews} of ${analytics.applications}), showing the profile clears screening when matched, but closing interviews remains open.`
        : `With ${analytics.applications} applications and 0 interviews, the bottleneck sits at initial screening before a live conversation starts.`

  const xrayEvidence = `Evidence: ${analytics.applications} ${analytics.applications === 1 ? 'application' : 'applications'} · ${analytics.responseCount} ${analytics.responseCount === 1 ? 'response' : 'responses'} (${respRateText}) · ${analytics.interviews} ${analytics.interviews === 1 ? 'interview' : 'interviews'} (${intRateText}) · ${analytics.offers} ${analytics.offers === 1 ? 'offer' : 'offers'}.`

  const skillGapNote =
    input.topSkill && input.dreamRole && input.dreamRole !== input.role
      ? `Positioning moves from ${role} toward ${dream} anchored on ${skill}; bridge any unstated requirements by pairing ${skill} directly with ${dream} deliverables.`
      : input.topSkill
        ? `Your ledger anchors on ${skill} for ${dream}; make that single skill visible in the top third of every application.`
        : `No specific top skill was entered for ${dream}; naming one verifiable core skill sharpens screening match.`

  const skillGapEvidence = `Evidence: entered role "${input.role || 'not specified'}", target "${input.dreamRole || 'not specified'}", top skill "${input.topSkill || 'not specified'}".`

  const autopsyHypothesis =
    analytics.funnel.biggestDropStage === 'interview_to_offer'
      ? `Interpretation: screening worked (${analytics.interviews} interviews), so the drop likely happened in late-stage role alignment or interview storytelling rather than application volume.`
      : analytics.silenceRatePct !== null && analytics.silenceRatePct >= 60
        ? `Interpretation: ${silenceText} silence suggests cold-portal congestion or title mismatch before a human reviewer read the full record.`
        : `Interpretation: the primary filter sat between dispatch and first interview (${intRateText} callback rate), typical of crowded general job boards.`

  const monthEvidence = analytics.bestMonthByReturn
    ? analytics.bestMonthByReturn.source === 'monthly_data'
      ? `Best return month: ${analytics.bestMonthByReturn.month} (${analytics.bestMonthByReturn.interviews}/${analytics.bestMonthByReturn.applications}, ${analytics.bestMonthByReturn.returnRatePct}%).`
      : `User-marked best month: ${analytics.bestMonthByReturn.month}.`
    : 'No peak month recorded.'

  const autopsyEvidence = `Evidence: ${analytics.noResponseCount} unanswered (${silenceText}) · ${analytics.rejections} rejections · ${analytics.interviews} interviews · ${monthEvidence}`

  const prescriptions: CareerPrescriptionItem[] = [
    {
      title: 'Targeted Applications',
      category: 'targeted_applications',
      action:
        analytics.applications >= 50
          ? `Cut cold-portal volume and send focused, tailored dispatches only to ${dream} roles where ${skill} matches the core brief.`
          : `Send weekly batches of tailored ${dream} applications citing ${skill} directly in the opening two lines.`,
      evidenceMetric: `Tied to: ${analytics.applications} applications at ${intRateText} interview rate (${silenceText} silence).`,
    },
    {
      title: 'Skill Proof Project',
      category: 'skill_proof_project',
      action: `Publish one concise, inspectable ${skill} artifact built for a real ${dream} problem and link it at the top of your resume.`,
      evidenceMetric: `Tied to: entered top skill (${input.topSkill || 'none specified'}) and target role (${dream}).`,
    },
    {
      title: 'Referral Outreach',
      category: 'referral_outreach',
      action: `Before applying on public boards, send brief, specific notes with your ${skill} proof to hiring managers or peers on ${dream} teams.`,
      evidenceMetric: `Tied to: ${analytics.noResponseCount} unanswered applications (${silenceText} silence rate).`,
    },
  ]

  return {
    analytics,
    xrayInterpretation,
    xrayEvidence,
    skillGapNote,
    skillGapEvidence,
    autopsyHypothesis,
    autopsyEvidence,
    prescriptions,
    validatedByModel: false,
  }
}

function allowedPercentStrings(a: CareerAnalytics): Set<string> {
  const vals: Array<number | null> = [
    a.responseRatePct,
    a.interviewRatePct,
    a.offerRatePct,
    a.offerPerAppPct,
    a.silenceRatePct,
    a.bestMonthByReturn?.source === 'monthly_data'
      ? a.bestMonthByReturn.returnRatePct
      : null,
  ]
  const out = new Set<string>()
  for (const v of vals) {
    if (v === null) continue
    out.add(String(v))
    out.add(String(Math.round(v)))
    out.add(v.toFixed(1))
    out.add(v.toFixed(0))
  }
  return out
}

function findInventedPercentages(
  text: string,
  allowed: Set<string>,
): string[] {
  const matches = text.match(/\b\d+(?:\.\d+)?%/g) ?? []
  const bad: string[] = []
  for (const m of matches) {
    const num = m.slice(0, -1)
    const rounded = String(Math.round(Number(num)))
    if (!allowed.has(num) && !allowed.has(rounded)) {
      bad.push(m)
    }
  }
  return bad
}

export interface RawAiCareerFields {
  xrayInterpretation?: unknown
  skillGapNote?: unknown
  autopsyHypothesis?: unknown
  prescriptions?: unknown
}

export function validateAndBuildCareerReport(
  input: AnalyticsInput,
  analytics: CareerAnalytics,
  aiFields: RawAiCareerFields | null,
): CareerReport {
  const fallback = buildDeterministicCareerReport(input, analytics)
  if (!aiFields) return fallback

  const allowedPct = allowedPercentStrings(analytics)
  const rejectedReasons: string[] = []

  const checkLine = (
    raw: unknown,
    fieldName: string,
    fallbackValue: string,
  ): string => {
    if (typeof raw !== 'string' || raw.trim().length < 15) {
      rejectedReasons.push(`${fieldName}: missing or too short`)
      return fallbackValue
    }
    const clean = raw.trim().slice(0, 320)
    const invented = findInventedPercentages(clean, allowedPct)
    if (invented.length > 0) {
      rejectedReasons.push(
        `${fieldName}: invented percentage (${invented.join(', ')})`,
      )
      return fallbackValue
    }
    return clean
  }

  const xrayInterpretation = checkLine(
    aiFields.xrayInterpretation,
    'xrayInterpretation',
    fallback.xrayInterpretation,
  )
  const skillGapNote = checkLine(
    aiFields.skillGapNote,
    'skillGapNote',
    fallback.skillGapNote,
  )
  const autopsyHypothesis = checkLine(
    aiFields.autopsyHypothesis,
    'autopsyHypothesis',
    fallback.autopsyHypothesis,
  )

  const prescriptions = fallback.prescriptions.map((baseItem, idx) => {
    const rawList = Array.isArray(aiFields.prescriptions)
      ? aiFields.prescriptions
      : []
    const candidate = rawList[idx] as Record<string, unknown> | undefined
    const rawAction = candidate?.action
    const validatedAction = checkLine(
      rawAction,
      `prescriptions[${idx}].action`,
      baseItem.action,
    )
    return {
      ...baseItem,
      action: validatedAction,
    }
  })

  return {
    analytics,
    xrayInterpretation,
    xrayEvidence: fallback.xrayEvidence,
    skillGapNote,
    skillGapEvidence: fallback.skillGapEvidence,
    autopsyHypothesis,
    autopsyEvidence: fallback.autopsyEvidence,
    prescriptions,
    validatedByModel: rejectedReasons.length === 0,
    rejectedReasons: rejectedReasons.length > 0 ? rejectedReasons : undefined,
  }
}
