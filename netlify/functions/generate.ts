import { createHash, randomBytes } from 'node:crypto'
import OpenAI from 'openai'
import {
  getExcludedArchiveSlugs,
  getReadyDatabase,
  sanitizeDbError,
} from './_db.js'
import {
  buildDeterministicCareerReport,
  computeCareerAnalytics,
  validateAndBuildCareerReport,
  type CareerAnalytics,
  type CareerReport,
  type RawAiCareerFields,
} from './_analytics.js'

interface GenerateInput {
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
  monthly: Array<[number, number]> | null
  isPublic: boolean
}

interface Narrative {
  persona: string
  personaLine: string
  urduLine: string
  numbersLine: string
  ratioLine: string
  peakLine: string
  letter: string
  nextMove: string
  careerReport: CareerReport
}

const REQUIRED_NARRATIVE_KEYS: Array<Exclude<keyof Narrative, 'careerReport'>> = [
  'persona',
  'personaLine',
  'urduLine',
  'numbersLine',
  'ratioLine',
  'peakLine',
  'letter',
  'nextMove',
]

function trimCap(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, maxLen)
}

function parseNumberField(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${fieldName} must be a valid number.`)
  }
  const rounded = Math.trunc(value)
  if (rounded !== value || rounded < 0 || rounded > 100000) {
    throw new Error(`${fieldName} must be a whole number between 0 and 100000.`)
  }
  return rounded
}

function parseMonthly(value: unknown): Array<[number, number]> | null {
  if (value === undefined || value === null) return null
  if (!Array.isArray(value) || value.length !== 12) {
    throw new Error('monthly must be an array of 12 pairs.')
  }
  return value.map((pair, i) => {
    if (!Array.isArray(pair) || pair.length !== 2) {
      throw new Error(`monthly[${i}] must be [applications, interviews].`)
    }
    return [
      parseNumberField(pair[0], `monthly[${i}] applications`),
      parseNumberField(pair[1], `monthly[${i}] interviews`),
    ] as [number, number]
  })
}

function validateInput(body: unknown): GenerateInput {
  if (!body || typeof body !== 'object') {
    throw new Error('Request body must be a JSON object.')
  }
  const data = body as Record<string, unknown>

  const displayName = trimCap(data.displayName, 60)
  if (!displayName) {
    throw new Error('displayName is required.')
  }

  const applications = parseNumberField(data.applications, 'applications')
  const interviews = parseNumberField(data.interviews, 'interviews')
  const rejections = parseNumberField(data.rejections, 'rejections')
  const offers = parseNumberField(data.offers, 'offers')

  return {
    displayName,
    role: trimCap(data.role, 80),
    dreamRole: trimCap(data.dreamRole, 80),
    applications,
    interviews,
    rejections,
    offers,
    hardestMonth: trimCap(data.hardestMonth, 20),
    peakMonth: trimCap(data.peakMonth, 20),
    topSkill: trimCap(data.topSkill, 80),
    storyText: trimCap(data.storyText, 2000),
    monthly: parseMonthly(data.monthly),
    isPublic: data.isPublic === true,
  }
}

function generateSlug(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = randomBytes(8)
  let slug = ''
  for (let i = 0; i < 8; i++) {
    slug += alphabet[bytes[i] % alphabet.length]
  }
  return slug
}

function buildFallbackNarrative(
  input: GenerateInput,
  analytics: CareerAnalytics,
): Narrative {
  const role = input.role || 'Candidate'
  const dream = input.dreamRole || role
  const skill = input.topSkill || 'core craft'
  const hardest = input.hardestMonth || ''
  const peak = input.peakMonth || ''
  const hasMonthly = Boolean(input.monthly)
  const callbackRate =
    input.applications > 0
      ? Math.round((input.interviews / input.applications) * 100)
      : 0

  const skillWord = skill.split(/\s+/)[0] || 'Craft'
  const roleWord = role.split(/\s+/).slice(-1)[0] || 'Candidate'

  let persona = `${roleWord} on Record`
  if (input.offers > 0) {
    persona = `${skillWord} Closer`
  } else if (input.applications >= 100) {
    persona = `${input.applications}-Dispatch ${roleWord}`
  } else if (input.interviews >= 10) {
    persona = `${skillWord} Shortlister`
  }

  const personaLine =
    input.offers > 0
      ? `${input.displayName} (${role}) filed ${input.applications} applications using ${skill} and closed ${input.offers} ${input.offers === 1 ? 'offer' : 'offers'}.`
      : `${input.displayName} (${role}) filed ${input.applications} applications toward ${dream} with ${skill} on the ledger.`
  const urduLine =
    input.offers > 0
      ? `2026 میں ${input.applications} درخواستوں اور ${input.interviews} انٹرویوز کے بعد آفر حاصل کی۔`
      : `2026 میں ${input.applications} درخواستیں اور ${input.interviews} انٹرویو — کوشش ریکارڈ پر ہے۔`
  const numbersLine = `${input.applications} applications sent. ${input.interviews} interviews booked (${callbackRate}% callback rate). ${input.offers} ${input.offers === 1 ? 'offer' : 'offers'}.`
  const ratioLine =
    input.rejections > 0
      ? `${input.rejections} rejections logged alongside ${input.interviews} live interviews.`
      : `${input.interviews} interviews recorded with zero formal rejections logged.`

  let peakLine: string
  if (hardest && peak) {
    peakLine = hasMonthly
      ? `Monthly ledger low: ${hardest}. Peak return: ${peak}.`
      : `You marked ${hardest} as the hardest month and ${peak} as the best.`
  } else if (hardest) {
    peakLine = `You marked ${hardest} as the hardest month.`
  } else if (peak) {
    peakLine = `You marked ${peak} as the best month.`
  } else {
    peakLine = `${input.applications} applications logged across 2026.`
  }

  const monthSentence =
    hardest && peak
      ? hasMonthly
        ? `${hardest} was the slowest stretch; ${peak} brought the highest return.`
        : `You marked ${hardest} as hardest and ${peak} as best.`
      : ''

  const letter = `Dear ${input.displayName}, from the ${dream} desk in 2027: the 2026 ledger shows ${input.applications} applications, ${input.interviews} interviews, and ${input.rejections} rejections. ${monthSentence} The work you put into ${skill} carried those ${input.interviews} conversations. Keep the numbers visible and the pitches direct.`.replace(
    /\s+/g,
    ' ',
  )
  const nextMove =
    input.interviews > 0
      ? `Use your ${input.interviews} interview notes to sharpen one ${skill} case study and apply directly to 5 ${dream} teams in Q1 2027.`
      : `Target 10 ${dream} listings with one working ${skill} sample attached to each application in Q1 2027.`

  return {
    persona,
    personaLine,
    urduLine,
    numbersLine,
    ratioLine,
    peakLine,
    letter,
    nextMove,
    careerReport: buildDeterministicCareerReport(input, analytics),
  }
}

function parseNarrativeResponse(
  raw: string,
  input: GenerateInput,
  analytics: CareerAnalytics,
): Narrative | null {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  const parsed: unknown = JSON.parse(stripped)
  if (!parsed || typeof parsed !== 'object') {
    return null
  }
  const obj = parsed as Record<string, unknown>

  for (const key of REQUIRED_NARRATIVE_KEYS) {
    const val = obj[key]
    if (typeof val !== 'string' || val.trim().length === 0) {
      return null
    }
  }

  const aiCareerFields: RawAiCareerFields = {
    xrayInterpretation: obj.xrayInterpretation,
    skillGapNote: obj.skillGapNote,
    autopsyHypothesis: obj.autopsyHypothesis,
    prescriptions: obj.prescriptions,
  }

  return {
    persona: (obj.persona as string).trim(),
    personaLine: (obj.personaLine as string).trim(),
    urduLine: (obj.urduLine as string).trim(),
    numbersLine: (obj.numbersLine as string).trim(),
    ratioLine: (obj.ratioLine as string).trim(),
    peakLine: (obj.peakLine as string).trim(),
    letter: (obj.letter as string).trim(),
    nextMove: (obj.nextMove as string).trim(),
    careerReport: validateAndBuildCareerReport(input, analytics, aiCareerFields),
  }
}

async function generateNarrativeWithAI(
  input: GenerateInput,
  analytics: CareerAnalytics,
): Promise<{ narrative: Narrative; usedFallback: boolean }> {
  const openai = new OpenAI()

  const evidenceObject = {
    applications: analytics.applications,
    interviews: analytics.interviews,
    rejections: analytics.rejections,
    offers: analytics.offers,
    responseCount: analytics.responseCount,
    noResponseCount: analytics.noResponseCount,
    responseRatePct: analytics.responseRatePct,
    interviewRatePct: analytics.interviewRatePct,
    offerRatePct: analytics.offerRatePct,
    offerPerAppPct: analytics.offerPerAppPct,
    silenceRatePct: analytics.silenceRatePct,
    bestMonthByReturn: analytics.bestMonthByReturn,
    slowestMonth: analytics.slowestMonth,
    monthlyTrend: analytics.monthlyTrend,
    monthlyTrendDetail: analytics.monthlyTrendDetail,
    funnel: analytics.funnel,
  }

  const userDetails = [
    `Name: ${input.displayName}`,
    input.role ? `Current role: ${input.role}` : null,
    input.dreamRole ? `Dream role: ${input.dreamRole}` : null,
    `Applications sent: ${input.applications}`,
    `Interviews: ${input.interviews}`,
    `Rejections: ${input.rejections}`,
    `Offers: ${input.offers}`,
    input.hardestMonth ? `Hardest month (user marked): ${input.hardestMonth}` : null,
    input.peakMonth ? `Peak month (user marked): ${input.peakMonth}` : null,
    `Monthly breakdown provided: ${input.monthly ? 'yes' : 'no'}`,
    input.topSkill ? `Top skill: ${input.topSkill}` : null,
    input.storyText ? `User story (may be in Urdu or English): ${input.storyText}` : null,
    '',
    'COMPUTED EVIDENCE OBJECT (authoritative — never invent or alter any number or percentage):',
    JSON.stringify(evidenceObject, null, 2),
  ]
    .filter((line) => line !== null)
    .join('\n')

  const systemPrompt = [
    'You are the editor for The Rozgar Times (2026 year-end edition). Write in crisp, specific newspaper voice with short sentences grounded strictly in the computed Evidence Object and user fields.',
    'The user story may be written in Urdu (Arabic script or Roman Urdu) or English. All fields except urduLine MUST be in English. urduLine MUST be in natural Urdu script.',
    'Strict honesty rules: NEVER invent rates, percentages, skills, or achievements. Every percentage you mention MUST match a number in the Evidence Object. Never blame the user. If Monthly breakdown provided is "no", phrase hardest/best month as "you marked <month>". Match hired state (offers > 0) vs seeking state (offers === 0) consistently.',
    'Return STRICT JSON ONLY with NO markdown, NO code fences, and NO extra keys.',
    'Exact required JSON shape:',
    '{',
    '  "persona": "specific 2 to 4 word persona title anchored to their role, top skill, or numbers",',
    '  "personaLine": "one sharp newspaper line citing their real figures and role",',
    '  "urduLine": "one factual, warm line in Urdu script summarising their 2026 ledger",',
    '  "numbersLine": "one data-driven line about their applications, interviews, and offers",',
    '  "ratioLine": "one factual line comparing rejections and interviews",',
    '  "peakLine": "one line about their hardest and best month (say you marked if no monthly breakdown)",',
    '  "letter": "a short letter from their 2027 desk, 60 to 85 words, citing their real numbers, dream role, and top skill",',
    '  "nextMove": "one concrete, actionable next move for Q1 2027 based on their numbers",',
    '  "xrayInterpretation": "1 to 2 crisp sentences interpreting the computed rates in the Evidence Object without inventing any new percentage",',
    '  "skillGapNote": "1 to 2 sentences on bridging current role to dream role using ONLY their entered topSkill and role fields, never inventing unstated skills",',
    '  "autopsyHypothesis": "1 to 2 sentences offering one non-blaming hypothesis for where applications dropped off based on the Evidence Object funnel and silence rate",',
    '  "prescriptions": [',
    '    { "category": "targeted_applications", "action": "1 concrete sentence on targeted applications grounded in their role and numbers" },',
    '    { "category": "skill_proof_project", "action": "1 concrete sentence on one proof project using ONLY their entered topSkill and dreamRole" },',
    '    { "category": "referral_outreach", "action": "1 concrete sentence on direct outreach or referrals grounded in their silence rate and dreamRole" }',
    '  ]',
    '}',
  ].join('\n')

  const completion = await openai.chat.completions.create({
    model: 'gpt-5.4-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userDetails },
    ],
  })

  const content = completion.choices[0]?.message?.content ?? ''
  const parsed = parseNarrativeResponse(content, input, analytics)
  if (!parsed) {
    return {
      narrative: buildFallbackNarrative(input, analytics),
      usedFallback: true,
    }
  }
  return { narrative: parsed, usedFallback: false }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 })
  }

  let input: GenerateInput
  try {
    const body: unknown = await req.json()
    input = validateInput(body)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid request payload.'
    return Response.json({ error: message }, { status: 400 })
  }

  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`))
      }

      try {
        const analytics = computeCareerAnalytics(input)

        emit({
          type: 'stage',
          stage: 'setting',
          label: 'Setting the type & computing career analytics',
          detail: `${analytics.applications} apps · ${analytics.interviewRatePct ?? 0}% interview rate · ${analytics.silenceRatePct ?? 0}% silence`,
        })

        emit({
          type: 'stage',
          stage: 'writing',
          label: 'The editor is writing your persona & career brief',
          detail: 'Netlify AI Gateway · gpt-5.4-mini (evidence-validated)',
        })

        let narrative: Narrative
        let usedFallback = false
        try {
          const aiResult = await generateNarrativeWithAI(input, analytics)
          narrative = aiResult.narrative
          usedFallback = aiResult.usedFallback
        } catch {
          narrative = buildFallbackNarrative(input, analytics)
          usedFallback = true
        }

        if (usedFallback) {
          emit({
            type: 'stage',
            stage: 'fallback',
            label: 'The editor used the house style',
            detail: 'Fallback house copy applied',
          })
        }

        emit({
          type: 'stage',
          stage: 'archiving',
          label: 'Archiving your edition',
          detail: 'Netlify Database · writing edition, serial & cohort rank',
        })

        const { sql } = await getReadyDatabase()
        const slug = generateSlug()
        const deleteToken = randomBytes(24).toString('hex')
        const deleteTokenHash = createHash('sha256')
          .update(deleteToken)
          .digest('hex')
        const narrativeJson = JSON.stringify(narrative)
        const monthlyJson = input.monthly ? JSON.stringify(input.monthly) : null

        const rows = await sql`
          INSERT INTO wrapped_entries (
            slug,
            display_name,
            role,
            dream_role,
            applications,
            interviews,
            rejections,
            offers,
            hardest_month,
            peak_month,
            top_skill,
            story_text,
            persona,
            narrative,
            monthly_data,
            is_public,
            delete_token
          )
          VALUES (
            ${slug},
            ${input.displayName},
            ${input.role || null},
            ${input.dreamRole || null},
            ${input.applications},
            ${input.interviews},
            ${input.rejections},
            ${input.offers},
            ${input.hardestMonth || null},
            ${input.peakMonth || null},
            ${input.topSkill || null},
            ${input.storyText || null},
            ${narrative.persona},
            ${narrativeJson}::jsonb,
            ${monthlyJson}::jsonb,
            ${input.isPublic},
            ${deleteTokenHash}
          )
          RETURNING
            id,
            slug,
            created_at,
            display_name,
            role,
            dream_role,
            applications,
            interviews,
            rejections,
            offers,
            hardest_month,
            peak_month,
            top_skill,
            persona,
            narrative,
            monthly_data,
            is_public
        `

        const entry = rows[0] ?? {
          slug,
          display_name: input.displayName,
          role: input.role || null,
          dream_role: input.dreamRole || null,
          applications: input.applications,
          interviews: input.interviews,
          rejections: input.rejections,
          offers: input.offers,
          hardest_month: input.hardestMonth || null,
          peak_month: input.peakMonth || null,
          top_skill: input.topSkill || null,
          persona: narrative.persona,
          narrative,
          monthly_data: input.monthly,
          is_public: input.isPublic,
        }

        let editionNumber: number | null = null
        let archiveTotal: number | null = null
        let archivePercentile: number | null = null
        const saved = rows[0] as
          | { id?: string; created_at?: string }
          | undefined
        if (saved?.id) {
          try {
            const excludedSlugs = getExcludedArchiveSlugs()
            const statsRows = await sql`
              WITH target AS (
                SELECT id, created_at, applications, is_public
                FROM wrapped_entries
                WHERE slug = ${slug}
                LIMIT 1
              )
              SELECT
                (
                  SELECT COUNT(*)::int
                  FROM wrapped_entries w, target t
                  WHERE t.is_public = true
                    AND w.is_public = true
                    AND w.slug IS NOT NULL
                    AND NOT (LOWER(w.slug) = ANY(${excludedSlugs}))
                    AND (
                      w.created_at < t.created_at
                      OR (w.created_at = t.created_at AND w.id <= t.id)
                    )
                ) AS edition_number,
                (
                  SELECT COUNT(*)::int
                  FROM wrapped_entries w
                  WHERE w.is_public = true
                    AND w.slug IS NOT NULL
                    AND NOT (LOWER(w.slug) = ANY(${excludedSlugs}))
                ) AS archive_total,
                (
                  SELECT COUNT(*)::int
                  FROM wrapped_entries w, target t
                  WHERE w.is_public = true
                    AND w.slug IS NOT NULL
                    AND NOT (LOWER(w.slug) = ANY(${excludedSlugs}))
                    AND w.applications < t.applications
                ) AS less_count
            `
            const row = statsRows[0] as
              | {
                  edition_number?: number
                  archive_total?: number
                  less_count?: number
                }
              | undefined
            const serial = Number(row?.edition_number ?? 0)
            const total = Number(row?.archive_total ?? 0)
            const less = Number(row?.less_count ?? 0)
            if (input.isPublic && serial > 0) {
              editionNumber = serial
            }
            if (total > 0) {
              archiveTotal = total
              if (total >= 10) {
                archivePercentile = Math.round((less / total) * 100)
              }
            }
          } catch {
            editionNumber = null
            archiveTotal = null
            archivePercentile = null
          }
        }

        emit({
          type: 'stage',
          stage: 'done',
          label: 'Off the press',
          detail: editionNumber
            ? `Edition No. ${editionNumber} archived · /w/${slug} ready`
            : `Link-only edition saved · /w/${slug} ready`,
        })

        emit({
          type: 'result',
          slug,
          entry,
          narrative,
          usedFallback,
          editionNumber,
          archiveTotal,
          archivePercentile,
          deleteToken,
        })
      } catch (err) {
        emit({
          type: 'error',
          error: sanitizeDbError(
            err,
            'Could not save your edition to Netlify Database right now. Please try again.',
          ),
        })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  })
}
