import type {
  CareerAnalytics,
  CareerPrescriptionItem,
  CareerReport,
  WrappedEntry,
  WrappedNarrative,
} from '../types/wrapped'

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

function roundPct(num: number, den: number): number | null {
  if (den <= 0) return null
  return Math.round((num / den) * 1000) / 10
}

export function computeClientCareerAnalytics(
  entry: WrappedEntry,
): CareerAnalytics {
  const apps = Math.max(0, Math.trunc(entry.applications))
  const interviews = Math.max(0, Math.trunc(entry.interviews))
  const rejections = Math.max(0, Math.trunc(entry.rejections))
  const offers = Math.max(0, Math.trunc(entry.offers))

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

  const monthly =
    Array.isArray(entry.monthly_data) && entry.monthly_data.length === 12
      ? entry.monthly_data
      : null

  if (monthly) {
    let bestIdx = -1
    let bestScore = -1
    let slowIdx = -1
    let slowScore = Number.POSITIVE_INFINITY

    for (let i = 0; i < 12; i++) {
      const [mApps, mInts] = monthly[i]
      if (mApps > 0) {
        const ret = mInts / mApps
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
      const [bApps, bInts] = monthly[bestIdx]
      bestMonthByReturn = {
        month: MONTHS[bestIdx],
        applications: bApps,
        interviews: bInts,
        returnRatePct: roundPct(Math.min(bApps, bInts), bApps) ?? 0,
        source: 'monthly_data',
      }
    }
    if (slowIdx >= 0) {
      const [sApps, sInts] = monthly[slowIdx]
      slowestMonth = {
        month: MONTHS[slowIdx],
        applications: sApps,
        interviews: sInts,
        source: 'monthly_data',
      }
    }

    const h1Apps = monthly.slice(0, 6).reduce((s, [a]) => s + a, 0)
    const h2Apps = monthly.slice(6, 12).reduce((s, [a]) => s + a, 0)
    const h1Ints = monthly.slice(0, 6).reduce((s, [, c]) => s + c, 0)
    const h2Ints = monthly.slice(6, 12).reduce((s, [, c]) => s + c, 0)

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
    if (entry.peak_month) {
      bestMonthByReturn = {
        month: entry.peak_month,
        applications: 0,
        interviews: 0,
        returnRatePct: 0,
        source: 'user_marked',
      }
    }
    if (entry.hardest_month) {
      slowestMonth = {
        month: entry.hardest_month,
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

export function resolveCareerReport(
  entry: WrappedEntry,
  narrative: WrappedNarrative,
): CareerReport {
  if (narrative.careerReport && narrative.careerReport.analytics) {
    return narrative.careerReport
  }

  const analytics = computeClientCareerAnalytics(entry)
  const role = entry.role || 'your current role'
  const dream = entry.dream_role || entry.role || 'your target role'
  const skill = entry.top_skill || 'your primary skill'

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
        ? `Applications reached interviews at ${intRateText} (${analytics.interviews} of ${analytics.applications}), showing the profile clears screening when matched, while closing remains open.`
        : `With ${analytics.applications} applications and 0 interviews, the bottleneck sits at initial screening before a live conversation starts.`

  const xrayEvidence = `Evidence: ${analytics.applications} ${analytics.applications === 1 ? 'application' : 'applications'} · ${analytics.responseCount} ${analytics.responseCount === 1 ? 'response' : 'responses'} (${respRateText}) · ${analytics.interviews} ${analytics.interviews === 1 ? 'interview' : 'interviews'} (${intRateText}) · ${analytics.offers} ${analytics.offers === 1 ? 'offer' : 'offers'}.`

  const skillGapNote =
    entry.top_skill && entry.dream_role && entry.dream_role !== entry.role
      ? `Positioning moves from ${role} toward ${dream} anchored on ${skill}; bridge unstated requirements by pairing ${skill} directly with ${dream} deliverables.`
      : entry.top_skill
        ? `Your ledger anchors on ${skill} for ${dream}; place one verifiable ${skill} proof in the top third of every dispatch.`
        : `No specific top skill was entered for ${dream}; naming one verifiable core skill sharpens screening match.`

  const skillGapEvidence = `Evidence: entered role "${entry.role || 'not specified'}", target "${entry.dream_role || 'not specified'}", top skill "${entry.top_skill || 'not specified'}".`

  const autopsyHypothesis =
    analytics.funnel.biggestDropStage === 'interview_to_offer'
      ? `Interpretation: screening worked (${analytics.interviews} interviews), so the drop likely happened in late-stage role alignment or interview storytelling rather than volume.`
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
      evidenceMetric: `Tied to: entered top skill (${entry.top_skill || 'none specified'}) and target role (${dream}).`,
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

export interface ParallelStrategy {
  id: 'reality' | 'targeted' | 'networking'
  kicker: string
  headline: string
  isActual: boolean
  volumeLabel: string
  projectedInterviewsRange: string
  projectedOffersRange: string
  assumptions: string
  note: string
}

function formatRange(low: number, high: number, singular: string, plural: string): string {
  if (low === high) {
    return `${low} ${low === 1 ? singular : plural}`
  }
  return `${low}–${high} ${plural}`
}

/**
 * Deterministic parallel-universe strategy comparison.
 * Reality shows actual observed numbers; alternative strategies show illustrative
 * simulation ranges derived strictly from stated conversion assumptions (NOT predictions).
 */
export function buildParallelStrategies(
  analytics: CareerAnalytics,
  dreamRole: string | null,
  topSkill: string | null,
): ParallelStrategy[] {
  const apps = analytics.applications
  const ints = analytics.interviews
  const offers = analytics.offers
  const baseRate = apps > 0 ? ints / apps : 0.05
  const obsOfferRate =
    ints > 0 && offers > 0 ? Math.min(0.25, offers / ints) : null
  const dream = dreamRole || 'target role'
  const skill = topSkill || 'core skill'

  // Targeted strategy: ~40% volume (min 15, max 80), stated screening lift 1.3x–1.8x (capped 28%)
  const targetedApps =
    apps > 0 ? Math.max(15, Math.min(80, Math.round(apps * 0.4))) : 25
  const targetRateLow = Math.min(0.22, Math.max(0.08, baseRate * 1.3))
  const targetRateHigh = Math.min(0.28, Math.max(targetRateLow + 0.04, baseRate * 1.8))
  const tIntLow = Math.max(0, Math.round(targetedApps * targetRateLow))
  const tIntHigh = Math.max(tIntLow, Math.round(targetedApps * targetRateHigh))
  const tOffRateLow = obsOfferRate !== null ? obsOfferRate : 0.05
  const tOffRateHigh =
    obsOfferRate !== null ? Math.min(0.25, obsOfferRate * 1.25) : 0.1
  const tOffLow = Math.floor(tIntLow * tOffRateLow)
  const tOffHigh = Math.max(tOffLow, Math.round(tIntHigh * tOffRateHigh))

  // Networking-first strategy: ~20% volume (min 10, max 40), stated screening lift 1.8x–2.5x (capped 35%)
  const netApps =
    apps > 0 ? Math.max(10, Math.min(40, Math.round(apps * 0.2))) : 15
  const netRateLow = Math.min(0.28, Math.max(0.12, baseRate * 1.8))
  const netRateHigh = Math.min(0.35, Math.max(netRateLow + 0.05, baseRate * 2.5))
  const nIntLow = Math.max(0, Math.round(netApps * netRateLow))
  const nIntHigh = Math.max(nIntLow, Math.round(netApps * netRateHigh))
  const nOffRateLow = obsOfferRate !== null ? obsOfferRate : 0.05
  const nOffRateHigh =
    obsOfferRate !== null ? Math.min(0.3, obsOfferRate * 1.4) : 0.12
  const nOffLow = Math.floor(nIntLow * nOffRateLow)
  const nOffHigh = Math.max(nOffLow, Math.round(nIntHigh * nOffRateHigh))

  const fmtPctInt = (r: number) => `${Math.round(r * 100)}%`

  return [
    {
      id: 'reality',
      kicker: 'Edition A · Observed Reality',
      headline: 'Mass Applications (Actual 2026)',
      isActual: true,
      volumeLabel: `${apps.toLocaleString()} ${apps === 1 ? 'application' : 'applications'} sent`,
      projectedInterviewsRange: `${ints} ${ints === 1 ? 'interview' : 'interviews'} (${analytics.interviewRatePct ?? 0}% observed)`,
      projectedOffersRange: `${offers} ${offers === 1 ? 'offer' : 'offers'} recorded`,
      assumptions: 'Actual ledger figures entered for 2026 — no simulation.',
      note: `${analytics.noResponseCount} unanswered (${analytics.silenceRatePct ?? 0}% silence).`,
    },
    {
      id: 'targeted',
      kicker: 'Edition B · Simulation (Not a Prediction)',
      headline: 'Targeted Briefs Only',
      isActual: false,
      volumeLabel: `~${targetedApps} tailored ${dream} applications`,
      projectedInterviewsRange: `Simulated range: ${formatRange(tIntLow, tIntHigh, 'interview', 'interviews')}`,
      projectedOffersRange: `Simulated range: ${formatRange(tOffLow, tOffHigh, 'offer', 'offers')}`,
      assumptions: `Assumes ${targetedApps} briefs (${skill} proof attached), ${fmtPctInt(targetRateLow)}–${fmtPctInt(targetRateHigh)} interview rate, and ${fmtPctInt(tOffRateLow)}–${fmtPctInt(tOffRateHigh)} interview-to-offer conversion.`,
      note: 'Illustrative arithmetic range only; not a forecast or guarantee.',
    },
    {
      id: 'networking',
      kicker: 'Edition C · Simulation (Not a Prediction)',
      headline: 'Referral & Direct Outreach First',
      isActual: false,
      volumeLabel: `~${netApps} warm referrals & manager notes`,
      projectedInterviewsRange: `Simulated range: ${formatRange(nIntLow, nIntHigh, 'interview', 'interviews')}`,
      projectedOffersRange: `Simulated range: ${formatRange(nOffLow, nOffHigh, 'offer', 'offers')}`,
      assumptions: `Assumes ${netApps} direct ${dream} outreach dispatches, ${fmtPctInt(netRateLow)}–${fmtPctInt(netRateHigh)} interview rate, and ${fmtPctInt(nOffRateLow)}–${fmtPctInt(nOffRateHigh)} interview-to-offer conversion.`,
      note: 'Illustrative arithmetic range only; no outcome is guaranteed.',
    },
  ]
}
