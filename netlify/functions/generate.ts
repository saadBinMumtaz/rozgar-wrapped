import { randomBytes } from 'node:crypto'
import OpenAI from 'openai'
import { getReadyDatabase, sanitizeDbError } from './_db.js'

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
}

const REQUIRED_NARRATIVE_KEYS: Array<keyof Narrative> = [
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

function buildFallbackNarrative(input: GenerateInput): Narrative {
  const dream = input.dreamRole || input.role || 'your next big role'
  const skill = input.topSkill || 'consistency'
  const hardest = input.hardestMonth || 'the quiet months'
  const peak = input.peakMonth || 'your best stretch'

  let persona = 'The Relentless Builder'
  if (input.offers > 0) {
    persona = 'The Comeback Closer'
  } else if (input.applications >= 100) {
    persona = 'The Unstoppable Sprinter'
  } else if (input.interviews >= 10) {
    persona = 'The Interview Regular'
  }

  const personaLine = `${input.displayName}, you kept showing up in 2026 with ${skill} in your corner and your eyes on ${dream}.`
  const urduLine =
    input.offers > 0
      ? '2026 میں آپ کی محنت اور مستقل مزاجی رنگ لے آئی — یہ کامیابی آپ کا حق تھی۔'
      : '2026 میں آپ نے ہمت نہیں ہاری — ہر کوشش آپ کو آپ کے خواب کی منزل کے قریب لے آئی۔'
  const numbersLine = `${input.applications} applications sent and ${input.interviews} interviews earned — every click was a vote for your own future.`
  const ratioLine =
    input.rejections > 0
      ? `${input.rejections} rejections couldn't stop ${input.interviews} real conversations; every no narrowed the path to the right room.`
      : `${input.interviews} interviews and counting — you built momentum without letting the noise slow you down.`
  const peakLine = `You weathered ${hardest} and still turned ${peak} into proof that your timing is catching up to your effort.`
  const letter = `Dear ${input.displayName}, looking back from the seat of a ${dream}, I am so glad you didn't close your laptop during ${hardest}. Those ${input.applications} applications and all the hours you sharpened ${skill} were never wasted — they built the exact confidence you walk into meetings with now. Keep trusting your pace. The breakthrough you were working toward was closer than it felt.`
  const nextMove =
    input.interviews > 0
      ? `Turn your ${input.interviews} interview reps into a tight 2-minute story built around ${skill} and pitch 5 targeted ${dream} teams directly in Q1 2027.`
      : `Pick 10 companies hiring for ${dream}, showcase one concrete project built with ${skill}, and pair every application with a short direct note in early 2027.`

  return {
    persona,
    personaLine,
    urduLine,
    numbersLine,
    ratioLine,
    peakLine,
    letter,
    nextMove,
  }
}

function parseNarrativeResponse(raw: string): Narrative | null {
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

  return {
    persona: (obj.persona as string).trim(),
    personaLine: (obj.personaLine as string).trim(),
    urduLine: (obj.urduLine as string).trim(),
    numbersLine: (obj.numbersLine as string).trim(),
    ratioLine: (obj.ratioLine as string).trim(),
    peakLine: (obj.peakLine as string).trim(),
    letter: (obj.letter as string).trim(),
    nextMove: (obj.nextMove as string).trim(),
  }
}

async function generateNarrativeWithAI(
  input: GenerateInput,
): Promise<{ narrative: Narrative; usedFallback: boolean }> {
  const openai = new OpenAI()

  const userDetails = [
    `Name: ${input.displayName}`,
    input.role ? `Current role: ${input.role}` : null,
    input.dreamRole ? `Dream role: ${input.dreamRole}` : null,
    `Applications sent: ${input.applications}`,
    `Interviews: ${input.interviews}`,
    `Rejections: ${input.rejections}`,
    `Offers: ${input.offers}`,
    input.hardestMonth ? `Hardest month: ${input.hardestMonth}` : null,
    input.peakMonth ? `Peak month: ${input.peakMonth}` : null,
    input.topSkill ? `Top skill: ${input.topSkill}` : null,
    input.storyText ? `User story (may be in Urdu or English): ${input.storyText}` : null,
  ]
    .filter(Boolean)
    .join('\n')

  const systemPrompt = [
    'You are the writer for Rozgar Wrapped 2026, a celebratory year-in-review for job seekers.',
    'The user story may be written in Urdu (Arabic script or Roman Urdu) or English. All fields except urduLine MUST be in English. urduLine MUST be in natural Urdu script.',
    'Tone: celebratory, honest, warm, witty, specific, never pitying, never generic.',
    'Return STRICT JSON ONLY with NO markdown, NO code fences, and NO extra keys.',
    'Exact required JSON shape:',
    '{',
    '  "persona": "short persona title, 2 to 4 words",',
    '  "personaLine": "one warm, witty line explaining the persona",',
    '  "urduLine": "one warm, encouraging line in Urdu script summarising their 2026 job hunt year, written for a Pakistani job seeker",',
    '  "numbersLine": "one line about their application and interview numbers",',
    '  "ratioLine": "one line about rejections versus interviews, kind, never mocking",',
    '  "peakLine": "one line about their peak month and hardest month",',
    '  "letter": "a short letter from their future self, 60 to 90 words, warm and specific to their dream role and top skill",',
    '  "nextMove": "one concrete, encouraging next move for 2027 based on their numbers"',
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
  const parsed = parseNarrativeResponse(content)
  if (!parsed) {
    return { narrative: buildFallbackNarrative(input), usedFallback: true }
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
        emit({
          type: 'stage',
          stage: 'setting',
          label: 'Setting the type',
        })

        emit({
          type: 'stage',
          stage: 'writing',
          label: 'The editor is writing your persona',
          detail: 'Netlify AI Gateway · gpt-5.4-mini',
        })

        let narrative: Narrative
        let usedFallback = false
        try {
          const aiResult = await generateNarrativeWithAI(input)
          narrative = aiResult.narrative
          usedFallback = aiResult.usedFallback
        } catch {
          narrative = buildFallbackNarrative(input)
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
          detail: 'Netlify Database',
        })

        const { sql } = await getReadyDatabase()
        const slug = generateSlug()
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
            is_public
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
            true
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
          is_public: true,
        }

        let editionNumber: number | null = null
        let archiveTotal: number | null = null
        let archivePercentile: number | null = null
        const saved = rows[0] as
          | { id?: string; created_at?: string }
          | undefined
        if (saved?.id && saved?.created_at) {
          try {
            const serialRows = await sql`
              SELECT COUNT(*)::int AS edition_number
              FROM wrapped_entries
              WHERE slug IS DISTINCT FROM 'demo'
                AND (
                  created_at < ${saved.created_at}
                  OR (created_at = ${saved.created_at} AND id <= ${saved.id})
                )
            `
            const raw = (
              serialRows[0] as { edition_number?: number } | undefined
            )?.edition_number
            if (typeof raw === 'number' && raw > 0) {
              editionNumber = raw
            }
          } catch {
            editionNumber = null
          }

          try {
            const cohortRows = await sql`
              SELECT
                COUNT(*)::int AS archive_total,
                COUNT(*) FILTER (WHERE applications < ${input.applications})::int AS less_count
              FROM wrapped_entries
              WHERE is_public = true
                AND slug IS DISTINCT FROM 'demo'
            `
            const cohort = cohortRows[0] as
              | { archive_total?: number; less_count?: number }
              | undefined
            const total = Number(cohort?.archive_total ?? 0)
            const less = Number(cohort?.less_count ?? 0)
            if (total > 0) {
              archiveTotal = total
              if (total >= 10) {
                archivePercentile = Math.round((less / total) * 100)
              }
            }
          } catch {
            archiveTotal = null
            archivePercentile = null
          }
        }

        emit({
          type: 'stage',
          stage: 'done',
          label: 'Off the press',
          detail: editionNumber
            ? `Edition No. ${editionNumber} ready`
            : 'Share link ready',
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
